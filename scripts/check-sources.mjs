#!/usr/bin/env node
// Source link checker — pure Node ESM, zero LLM calls.
//
// Requests every official link the data layer ships (see
// scripts/lib/source-entries.mjs — the list is read live from src/lib, never
// hardcoded), classifies each result honestly and writes a snapshot to
// data/source-health.json that the /health page renders.
//
//   node scripts/check-sources.mjs               live check, writes snapshot
//   node scripts/check-sources.mjs --dry-run     no network, no write
//   node scripts/check-sources.mjs --concurrency=4 --timeout=12000 --out=<file>
//
// The snapshot file is rewritten only when a status, final URL or content
// hash changed against the existing file (or with --force). A weekly run with
// nothing new therefore leaves the committed file untouched — no commit.
//
// Exit codes: 0 = ran (even if some links are broken), 1 = bad entries or
// arguments, 2 = nothing at all was reachable (snapshot not written — the
// runner probably has no network, and an all-unreachable snapshot would be
// a false report).

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { collectSourceEntries, KIND_LABELS, isRegistryEntry } from "./lib/source-entries.mjs";
import {
  HASH_BODY_LIMIT,
  MAX_REDIRECTS,
  RAW_MARKERS_LIMIT,
  STALE_AFTER_DAYS,
  STATUSES,
  VISIBLE_MARKERS_LIMIT,
  classifyRequest,
  hashBody,
  normalizeBodyText,
  summarize,
} from "./lib/source-status.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_OUT = "data/source-health.json";

// A standard browser-compatible UA string that still names the tool and its
// policy page. Some agency WAFs return 403 to unknown UA families outright
// (e.g. USDA on the "compatible; ..." form), which would hide real 404s and
// real 200s behind a blanket block.
const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 CivicClaimSourceCheck/1.0 (+https://civicclaim.tech/health)";

function parseArgs(argv) {
  const args = {
    dryRun: false,
    concurrency: 4,
    timeout: 12000,
    out: resolve(ROOT, DEFAULT_OUT),
    limit: 0,
    force: false,
  };
  for (const a of argv) {
    if (a === "--dry-run" || a === "--dry-run=true") args.dryRun = true;
    else if (a === "--force") args.force = true;
    else if (a === "-h" || a === "--help") args.help = true;
    else if (a.startsWith("--concurrency=")) args.concurrency = Number(a.split("=")[1]);
    else if (a.startsWith("--timeout=")) args.timeout = Number(a.split("=")[1]);
    else if (a.startsWith("--out=")) args.out = resolve(ROOT, a.slice(6));
    else if (a.startsWith("--limit=")) args.limit = Number(a.split("=")[1]);
    else return { error: `unknown argument: ${a}` };
  }
  if (!(args.concurrency >= 1 && args.concurrency <= 16)) {
    return { error: "--concurrency must be 1..16" };
  }
  if (!(args.timeout >= 1000 && args.timeout <= 60000)) {
    return { error: "--timeout must be 1000..60000 ms" };
  }
  return args;
}

const HELP = `Usage: node scripts/check-sources.mjs [--dry-run] [--force] [--concurrency=N] [--timeout=MS] [--out=PATH] [--limit=N]

The snapshot is rewritten only when a status, final URL or content hash
changed against the existing file (or with --force).`;

// ---------------------------------------------------------------- network ---

async function readBodyStart(res) {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks = [];
  let read = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      read += value.byteLength;
      if (read >= HASH_BODY_LIMIT) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
  } finally {
    try { reader.releaseLock(); } catch { /* already released */ }
  }
  const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return new TextDecoder("utf-8", { fatal: false }).decode(buf.subarray(0, HASH_BODY_LIMIT));
}

/** One request chain: follow redirects manually, recording every hop. */
export async function checkUrl(url, timeoutMs) {
  const chain = [];
  let current = url;
  let res = null;
  let readErr = null;
  const started = Date.now();
  const controller = new AbortController();
  // Abort with a TimeoutError name so reasonForError() records "timeout".
  const timer = setTimeout(
    () => controller.abort(Object.assign(new Error("timeout"), { name: "TimeoutError" })),
    timeoutMs,
  );
  const options = () => ({
    redirect: "manual",
    signal: controller.signal,
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Cache-Control": "no-cache",
    },
  });
  try {
    res = await fetch(current, options());
    for (let hop = 0; hop < MAX_REDIRECTS && res.status >= 300 && res.status < 400; hop += 1) {
      const location = res.headers.get("location");
      if (!location) break;
      let next;
      try { next = new URL(location, current).toString(); } catch { break; }
      if (next === current) break;
      chain.push({ from: current, status: res.status, to: next });
      current = next;
      res = await fetch(current, options());
    }
  } catch (err) {
    clearTimeout(timer);
    return {
      httpStatus: null,
      status: "unreachable",
      reason: classifyRequest({ error: err }).reason,
      finalUrl: current !== url ? current : null,
      redirects: chain,
      contentHash: null,
      ms: Date.now() - started,
    };
  }
  let text = "";
  try {
    text = await readBodyStart(res);
  } catch (err) {
    readErr = err;
  } finally {
    clearTimeout(timer);
  }
  const bodyStart = normalizeBodyText(text).slice(0, VISIBLE_MARKERS_LIMIT).toLowerCase();
  // markup is searched too: an Incapsula shell is a bare iframe with no visible text
  const rawStart = text.slice(0, RAW_MARKERS_LIMIT).toLowerCase();
  const loop = res.status >= 300 && res.status < 400;
  const verdict = classifyRequest({
    httpStatus: res.status,
    redirects: chain.length,
    loop,
    bodyStart,
    rawStart,
    error: readErr,
  });
  const hashable = verdict.status === "ok" || verdict.status === "redirect";
  return {
    httpStatus: res.status,
    ...verdict,
    finalUrl: current !== url ? current : null,
    redirects: chain,
    contentHash: hashable ? hashBody(text) : null,
    contentType: res.headers.get("content-type"),
    ms: Date.now() - started,
  };
}

async function runPool(urls, concurrency, worker) {
  const out = new Map();
  let next = 0;
  let lastStart = 0;
  const lane = async () => {
    for (;;) {
      const i = next++;
      if (i >= urls.length) return;
      // Bot-polite pacing: no two requests start closer than 150 ms.
      const wait = 150 - (Date.now() - lastStart);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastStart = Date.now();
      out.set(urls[i], await worker(urls[i]));
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, lane));
  return out;
}

// ------------------------------------------------------------------ state ---

function readSnapshot(path) {
  try {
    const snap = JSON.parse(readFileSync(path, "utf8"));
    return { snap, byId: new Map((snap.entries ?? []).map((e) => [e.id, e])) };
  } catch {
    return { snap: null, byId: new Map() };
  }
}

/** True when any field a reader cares about changed between two snapshots. */
export function snapshotChanged(prev, entries) {
  if (!prev) return true;
  const before = new Map((prev.entries ?? []).map((e) => [e.id, e]));
  if (before.size !== entries.length) return true;
  for (const e of entries) {
    const old = before.get(e.id);
    if (!old) return true;
    if (old.status !== e.status || old.httpStatus !== e.httpStatus) return true;
    if (old.finalUrl !== e.finalUrl || old.contentHash !== e.contentHash) return true;
  }
  return false;
}

// ------------------------------------------------------------------- main ---

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return 0; }
  if (args.error) { console.error(`check-sources: ${args.error}\n${HELP}`); return 1; }

  const { entries, errors } = await collectSourceEntries();
  if (errors.length) {
    console.error(`check-sources: ${errors.length} data problem(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    return 1;
  }
  let list = entries;
  if (args.limit > 0) list = entries.slice(0, args.limit);

  const urls = [...new Set(list.map((e) => e.url))];
  const byKind = Object.fromEntries(Object.keys(KIND_LABELS).map((k) => [k, list.filter((e) => e.kind === k).length]));
  const registryCount = list.filter(isRegistryEntry).length;

  if (args.dryRun) {
    console.log("dry run: no network requests, nothing written");
    console.log(`entries: ${list.length} (unique URLs: ${urls.length})`);
    console.log(`by kind: ${JSON.stringify(byKind)}`);
    console.log(`World Library registry sources: ${registryCount}`);
    const oldest = list.filter((e) => e.checkedAt).map((e) => e.checkedAt).sort()[0];
    console.log(`recorded check dates: ${oldest ?? "none"} .. ${list.filter((e) => e.checkedAt).map((e) => e.checkedAt).sort().at(-1) ?? "none"}`);
    selfCheck();
    const { snap } = readSnapshot(args.out);
    if (snap) {
      console.log(`existing snapshot: ${snap.generatedAt} — ${summarize(snap.entries).total} entries, reachable ${summarize(snap.entries).reachable}`);
    } else {
      console.log(`no snapshot yet at ${args.out}`);
    }
    console.log("first entries that would be checked:");
    for (const e of list.slice(0, 5)) console.log(`  ${e.id}  ${e.url}`);
    return 0;
  }

  const { snap: prev } = readSnapshot(args.out);
  const prevById = new Map((prev?.entries ?? []).map((e) => [e.id, e]));
  console.log(`checking ${urls.length} unique URLs (${list.length} entries), concurrency ${args.concurrency}, timeout ${args.timeout} ms`);

  const startedAt = new Date();
  let done = 0;
  const results = await runPool(urls, args.concurrency, async (url) => {
    const r = await checkUrl(url, args.timeout);
    done += 1;
    if (done % 25 === 0 || done === urls.length) {
      console.log(`  ${done}/${urls.length} done`);
    }
    return r;
  });

  const checkedAt = new Date().toISOString();
  const merged = list.map((e) => {
    const r = results.get(e.url);
    const old = prevById.get(e.id);
    return {
      id: e.id,
      kind: e.kind,
      title: e.title,
      operator: e.operator ?? null,
      jurisdiction: e.jurisdiction,
      url: e.url,
      programPath: e.programPath ?? null,
      checkedAt: e.checkedAt ?? null,
      status: r.status,
      reason: r.reason ?? null,
      httpStatus: r.httpStatus,
      finalUrl: r.finalUrl && r.finalUrl !== e.url ? r.finalUrl : null,
      redirects: r.redirects ?? [],
      contentHash: r.contentHash,
      previousHash: old?.contentHash ?? null,
      hashChanged: Boolean(old?.contentHash && r.contentHash && old.contentHash !== r.contentHash),
    };
  });

  const summary = summarize(merged, startedAt);
  if (summary.reachable === 0) {
    console.error("check-sources: no URL was reachable — network looks unavailable; snapshot NOT written");
    return 2;
  }

  summary.uniqueUrls = urls.length;

  // Where the run happened — a local network and a GitHub runner can reach
  // different hosts, so readers can tell which one produced the statuses.
  const runEnvironment = process.env.GITHUB_ACTIONS === "true" ? "github-actions" : "local";
  const snapshot = {
    schemaVersion: 1,
    generatedAt: checkedAt,
    tool: "scripts/check-sources.mjs",
    runEnvironment,
    settings: { concurrency: args.concurrency, timeoutMs: args.timeout, staleAfterDays: STALE_AFTER_DAYS },
    summary,
    entries: merged,
  };
  const changed = snapshotChanged(prev, merged);
  if (prev && !changed && !args.force) {
    console.log(`\nno change in status, final URL or content hash — keeping the existing snapshot (${prev.generatedAt})`);
    printSummary(summary, byKind);
    return 0;
  }

  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, `${JSON.stringify(snapshot, null, 2)}\n`);

  console.log(`\nwrote ${args.out}`);
  console.log(prev ? "changed against the previous snapshot" : "first snapshot");
  printSummary(summary, byKind);
  return 0;
}

function printSummary(s, byKind) {
  console.log(`\nTOTAL ${s.total}  reachable ${s.reachable} (ok ${s.ok}, redirect ${s.redirect})`);
  console.log(`bot-blocked ${s.botBlocked}  not-found ${s.notFound}  client-error ${s.clientError}  server-error ${s.serverError}  unreachable ${s.unreachable}`);
  console.log(`changed hashes ${s.changedHashes}  stale >${STALE_AFTER_DAYS}d ${s.stale} (of ${s.withCheckDate} with a check date)`);
  for (const [k, n] of Object.entries(byKind)) {
    console.log(`  ${k.padEnd(16)} ${String(n).padStart(3)}  ${JSON.stringify(s.byKind[k])}`);
  }
}

/** Offline proof that the classifier returns the documented statuses. */
export function selfCheck() {
  const cases = [
    [{ httpStatus: 200, redirects: 0, bodyStart: "snap eligibility" }, "ok"],
    [{ httpStatus: 200, redirects: 1, bodyStart: "moved page" }, "redirect"],
    [{ httpStatus: 403, redirects: 0 }, "bot-blocked"],
    [{ httpStatus: 429, redirects: 0 }, "bot-blocked"],
    [{ httpStatus: 200, redirects: 0, bodyStart: "just a moment..." }, "bot-blocked"],
    [
      {
        httpStatus: 200,
        redirects: 0,
        bodyStart: "",
        rawStart: '<html><body><iframe id="main-iframe" src="/_incapsula_resource?swudnsai=31&xinfo=1"></iframe></body></html>',
      },
      "bot-blocked",
    ],
    [{ httpStatus: 200, redirects: 0, bodyStart: "one moment, please... loader please wait while your request is being verified" }, "bot-blocked"],
    // a 2xx that carried no readable page is not ok
    [{ httpStatus: 200, redirects: 0, bodyStart: "" }, "unreachable"],
    [{ httpStatus: 404, redirects: 0 }, "not-found"],
    [{ httpStatus: 410, redirects: 0 }, "not-found"],
    [{ httpStatus: 401, redirects: 0 }, "client-error"],
    [{ httpStatus: 503, redirects: 0 }, "server-error"],
    [{ httpStatus: 301, redirects: 6, loop: true }, "redirect"],
    [{ httpStatus: null, redirects: 0, error: Object.assign(new Error("t"), { name: "AbortError" }) }, "unreachable"],
    [{ httpStatus: null, redirects: 0, error: Object.assign(new Error("t"), { name: "TimeoutError" }) }, "unreachable"],
    [{ httpStatus: 199, redirects: 0 }, "unreachable"],
  ];
  const bad = cases.filter(([input, want]) => classifyRequest(input).status !== want);
  if (bad.length) throw new Error(`classifier self-check failed: ${bad.length} case(s)`);
  if (STATUSES.length !== 7) throw new Error("classifier self-check failed: status list");
  console.log(`classifier self-check: ${cases.length}/${cases.length} statuses as documented`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => { process.exitCode = code; },
    (err) => { console.error(err); process.exitCode = 1; }
  );
}
