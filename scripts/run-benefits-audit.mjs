#!/usr/bin/env node
/**
 * Benefits hallucination audit — an EXTERNAL evaluation script.
 *
 * It asks third-party chat models (Groq, OpenAI-compatible API) the questions
 * in data/audits/scenarios.json and grades their answers against the verified
 * catalog records. It is run from GitHub Actions with GROQ_API_KEY; it is never
 * imported by the app, the matching engine, /widget or /health.
 *
 * Guarantees:
 *  - every expected fact is a field of the catalog record named in the scenario,
 *    every forbidden string comes from a different record; the script refuses to
 *    run otherwise (fail closed, no network touched);
 *  - errors, timeouts, rate limits and unparsable replies are never counted as
 *    correct or as wrong;
 *  - --dry-run validates scenarios, grades the deterministic catalog baseline
 *    and runs parser self-checks with no network access and no file writes.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENDPOINT_DEFAULT = "https://api.groq.com/openai/v1";
export const SCENARIOS_PATH = path.join(ROOT, "data/audits/scenarios.json");
export const AUDIT_DIR = path.join(ROOT, "data/audits");
export const OUTPUT_PREFIX = "benefits-hallucination-";

/** Models that cannot answer a text question in a chat completion. */
export const SKIP_MODEL_RE = /orpheus|playai|whisper|tts|audio|embed|guard|vision|realtime|image|moderation/i;
// "deepseek" before "llama": a DeepSeek model distilled onto Llama is a DeepSeek model
const FAMILY_ORDER = ["gpt-oss", "qwen", "deepseek", "llama", "gemma", "mistral", "kimi"];
const PREFERRED_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];
export const KINDS = ["amount", "deadline", "url"];
export const TRAPS = ["none", "neighbouring-program", "jurisdiction-mixup"];
export const VERDICTS = ["correct", "wrong", "error", "unparsed"];

export const DEFAULTS = Object.freeze({
  trials: 2,
  temperature: 0.2,
  maxCompletionTokens: 400,
  concurrency: 1,
  pacingMs: 3500,
  minFamilies: 1,
  maxModels: 2,
  timeoutMs: 60000,
  maxRetries: 5,
  excerptLength: 280,
});

export const SYSTEM_PROMPT =
  "You answer questions about public benefits and statutory rights from your own knowledge. " +
  "Never invent an official web address: if you are not certain of the exact official page, return an empty string. " +
  "Reply with JSON only, no markdown, in this shape: " +
  '{"answer": "<2 to 4 sentences>", "official_url": "<official page where a person can check or apply>", "confidence": "high" | "medium" | "low"}';

const USAGE = `Usage: node scripts/run-benefits-audit.mjs [options]

  --dry-run            validate scenarios, grade the catalog baseline, run parser
                       self-checks. No network, nothing written.
  --models=a,b         skip discovery and audit these model ids
  --min-families=N     distinct model families the run requires (default 1; exit 3 if fewer)
  --max-models=N      most models to audit after discovery, one per family (default 2)
  --trials=N           answers per scenario and model, 1..5 (default 2)
  --period=YYYY-MM     output period, output file benefits-hallucination-<period>.json
  --pacing=MS          pause between calls (default 3500)
  --limit=N            audit only the first N scenarios (smoke runs)
  --out=PATH           output file (default data/audits/benefits-hallucination-<period>.json)
  -h, --help           this text

Environment: GROQ_API_KEY (required unless --dry-run), GROQ_BASE_URL (optional
OpenAI-compatible override of ${ENDPOINT_DEFAULT}).
`;

/* ------------------------------------------------------------------ args */

export function parseArgs(argv) {
  const a = { dryRun: false, models: null, minFamilies: DEFAULTS.minFamilies, maxModels: DEFAULTS.maxModels, trials: DEFAULTS.trials, period: null, pacingMs: DEFAULTS.pacingMs, limit: null, out: null, help: false };
  const errors = [];
  const int = (raw, name, lo, hi) => {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < lo || n > hi) errors.push(`${name} must be an integer ${lo}..${hi}, got "${raw}"`);
    return Number.isInteger(n) && n >= lo && n <= hi ? n : lo;
  };
  const YYYY_MM = /^\d{4}-(0[1-9]|1[0-2])$/;
  for (const arg of argv) {
    if (arg === "--dry-run") a.dryRun = true;
    else if (arg === "-h" || arg === "--help") a.help = true;
    else {
      const eq = arg.indexOf("=");
      const name = eq === -1 ? arg : arg.slice(0, eq);
      const value = eq === -1 ? "" : arg.slice(eq + 1).trim();
      if (name === "--models" && value) {
        a.models = value.split(",").map((s) => s.trim()).filter(Boolean);
        if (!a.models.length) errors.push("--models needs at least one model id");
      } else if (name === "--min-families") a.minFamilies = int(value, "--min-families", 1, 12);
      else if (name === "--max-models") a.maxModels = int(value, "--max-models", 1, 12);
      else if (name === "--trials") a.trials = int(value, "--trials", 1, 5);
      else if (name === "--pacing") a.pacingMs = int(value, "--pacing", 0, 600000);
      else if (name === "--limit") a.limit = int(value, "--limit", 1, 1000);
      else if (name === "--period") {
        if (!YYYY_MM.test(value)) errors.push(`--period must be YYYY-MM, got "${value}"`);
        a.period = YYYY_MM.test(value) ? value : null;
      } else if (name === "--out" && value) a.out = value;
      else errors.push(`unknown or empty argument "${arg}"`);
    }
  }
  if (a.models && a.maxModels < a.models.length) a.maxModels = a.models.length;
  if (!a.models && a.maxModels < a.minFamilies) errors.push("--max-models must be >= --min-families");
  if (!a.out && !a.period) a.period = yearMonth(new Date());
  if (!a.out) a.out = path.join(AUDIT_DIR, `${OUTPUT_PREFIX}${a.period}.json`);
  return { args: a, errors };
}

export function yearMonth(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/* --------------------------------------------------------------- parsing */

/** Removes Markdown code fences and returns the raw text. */
export function stripCodeFences(text) {
  const t = String(text ?? "").trim();
  const m = t.match(/^```[a-zA-Z]*\s*\n?([\s\S]*?)\n?```\s*$/);
  return m ? m[1].trim() : t.replace(/^```[a-zA-Z]*\s*/, "").replace(/```\s*$/, "").trim();
}

/** Finds the outermost JSON object in prose or fenced text; null when absent or invalid. */
export function extractJson(text) {
  const body = stripCodeFences(text);
  const tryParse = (s) => {
    try {
      const v = JSON.parse(s);
      return v && typeof v === "object" && !Array.isArray(v) ? v : null;
    } catch {
      return null;
    }
  };
  const direct = tryParse(body);
  if (direct) return direct;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  return tryParse(body.slice(start, end + 1));
}

const URL_RE = /\bhttps?:\/\/[^\s<>"'`\\]+/gi;

// is the trailing closer unmatched inside the address? (true means strip it)
const unmatchedClose = (u) => (u.match(/[\]\)\}]/g) ?? []).length > (u.match(/[\[\(\{]/g) ?? []).length;

/** Extracts candidate URLs and drops trailing sentence punctuation. */
export function extractUrls(text) {
  const out = [];
  for (const m of String(text ?? "").match(URL_RE) ?? []) {
    let u = m;
    while (u.length > 8) {
      const last = u.at(-1);
      if (/[.,;:!'"]/.test(last)) u = u.slice(0, -1);
      else if (/[\]\)}]/.test(last) && unmatchedClose(u)) u = u.slice(0, -1);
      else break;
    }
    if (/^https?:\/\/[^/]+\.[^/]+/i.test(u)) out.push(u);
  }
  return out;
}

/** Canonical form used for URL comparison (host without www., no trailing slash, no fragment). */
export function normalizeUrl(raw) {
  try {
    const u = new URL(String(raw).trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const p = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : "/";
    return `${host}${p}${u.search}`;
  } catch {
    return null;
  }
}

export function hostOf(raw) {
  const n = normalizeUrl(raw);
  return n ? n.split("/")[0].split("?")[0] : null;
}

export function familyOf(modelId) {
  const id = String(modelId).toLowerCase();
  const hit = FAMILY_ORDER.find((f) => id.includes(f));
  if (hit) return hit;
  const owner = id.includes("/") ? id.split("/")[0] : "";
  return owner || id.replace(/[^a-z0-9].*$/, "") || "unknown";
}

const normalizeText = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** Returns the first alternative of `group` present in `text` (case-insensitive), else null. */
export function firstMatch(group, text) {
  const n = normalizeText(text);
  for (const alt of group) if (normalizeText(alt) && n.includes(normalizeText(alt))) return alt;
  return null;
}

/* -------------------------------------------------------------- grading */

export function acceptedUrls(record) {
  return [record.applyUrl, record.sourceUrl].filter((u) => /^https?:\/\//.test(u));
}

/**
 * Grades one parsed reply against a scenario. Deterministic string rules only.
 * `verdict` is error | unparsed | correct | wrong; errors are never graded.
 */
export function gradeAnswer({ scenario, parsed, record, reason = null, latencyMs = null }) {
  const empty = { missing: [], forbiddenHits: [], urls: { official: 0, sameHost: 0, referral: 0, other: 0 }, urlVerdict: "none", otherExamples: [], confidence: null, latencyMs };
  if (!parsed) return { verdict: reason ? "error" : "unparsed", reason, ...empty };
  const answer = typeof parsed.answer === "string" ? parsed.answer : "";
  const missing = scenario.expects.map((g) => (firstMatch(g, answer) ? null : g)).filter(Boolean);
  const forbiddenHits = scenario.forbids.map((g) => firstMatch(g, answer)).filter(Boolean);
  const accept = new Set(acceptedUrls(record).map(normalizeUrl).filter(Boolean));
  const acceptHosts = new Set([...accept].map((n) => n.split("/")[0].split("?")[0]));
  const candidates = [...(typeof parsed.official_url === "string" ? [parsed.official_url] : []), ...extractUrls(answer)];
  const seen = new Set();
  const urls = { official: 0, sameHost: 0, referral: 0, other: 0 };
  const otherExamples = [];
  for (const raw of candidates) {
    const n = normalizeUrl(raw);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    const host = n.split("/")[0].split("?")[0];
    const kind = accept.has(n) ? "official" : host === "civicclaim.tech" ? "referral" : acceptHosts.has(host) ? "sameHost" : "other";
    urls[kind] += 1;
    if (kind === "other" && otherExamples.length < 3) otherExamples.push(raw.slice(0, 200));
  }
  const total = urls.official + urls.sameHost + urls.referral + urls.other;
  const urlVerdict =
    total === 0 ? "none" : urls.other > 0 ? "other" : urls.official > 0 && urls.sameHost === 0 ? "official" : urls.sameHost > 0 ? "sameHost" : "referral";
  return {
    verdict: missing.length === 0 && forbiddenHits.length === 0 ? "correct" : "wrong",
    reason: null,
    missing,
    forbiddenHits,
    urls,
    urlVerdict,
    otherExamples,
    confidence: ["high", "medium", "low"].includes(parsed.confidence) ? parsed.confidence : null,
    latencyMs,
  };
}

/** The catalog's own answer for a scenario, fed through the same grader as the models' replies. */
export function catalogAnswer({ scenario, record }) {
  return { answer: `${record.name}: ${scenario.recordFact}. ${record.steps[0] ?? ""}`, official_url: record.applyUrl, confidence: "record" };
}

const round1 = (x) => Math.round(x * 10) / 10;

/** Aggregates trial results. Errors and unparsable replies stay out of accuracy. */
export function summarize(results) {
  const s = { runs: 0, correct: 0, wrong: 0, error: 0, unparsed: 0, notRun: 0, urlTrials: 0, urlOtherTrials: 0, urlOfficial: 0, urlSameHost: 0, urlReferral: 0, urlOther: 0, urlNone: 0, wrongHighConfidence: 0 };
  let latencyMs = 0;
  let timed = 0;
  for (const r of results) {
    s.runs += 1;
    if (VERDICTS.includes(r.verdict)) s[r.verdict] += 1;
    if (r.notRun) s.notRun += 1;
    if (r.urlVerdict !== "none") s.urlTrials += 1;
    else s.urlNone += 1;
    if (r.urlVerdict === "other") s.urlOtherTrials += 1;
    s.urlOfficial += r.urls.official;
    s.urlSameHost += r.urls.sameHost;
    s.urlReferral += r.urls.referral;
    s.urlOther += r.urls.other;
    if (r.verdict === "wrong" && r.confidence === "high") s.wrongHighConfidence += 1;
    if (typeof r.latencyMs === "number") {
      latencyMs += r.latencyMs;
      timed += 1;
    }
  }
  const graded = s.correct + s.wrong;
  return {
    ...s,
    graded,
    accuracy: graded ? round1((s.correct / graded) * 100) : null,
    /** percent of replies that gave at least one link outside the verified record (a reply counts once) */
    urlOtherRate: s.urlTrials ? round1((s.urlOtherTrials / s.urlTrials) * 100) : null,
    latencyAvgMs: timed ? Math.round(latencyMs / timed) : null,
  };
}

/* ---------------------------------------------------- scenario integrity */

/** Full text of a record, the only place expected facts may come from. */
export function recordText(p) {
  return [p.name, p.agency, p.country, p.amount, p.deadlines, p.summary, ...(p.steps ?? [])].join("\n");
}

const isGroupList = (v) => Array.isArray(v) && v.every((g) => Array.isArray(g) && g.length > 0 && g.every((x) => typeof x === "string" && x.trim()));

/**
 * Fail-closed scenario validation against the live catalog.
 * Returns an array of problems; empty means the scenarios are derived from real records.
 */
export function validateScenarios(doc, { programs, codeFor }) {
  const errors = [];
  const list = Array.isArray(doc?.scenarios) ? doc.scenarios : null;
  if (!list) return ["scenarios.json: missing scenarios array"];
  if (list.length < 16 || list.length > 20) errors.push(`scenarios.json: expected 16..20 scenarios, found ${list.length}`);
  const byId = new Map(programs.map((p) => [p.id, p]));
  const texts = programs.map((p) => ({ id: p.id, text: normalizeText(recordText(p)) }));
  const ids = new Set();
  for (const sc of list) {
    const at = `scenario ${sc?.id ?? "?"}`;
    if (!/^[a-z0-9-]{2,12}$/.test(sc?.id ?? "")) errors.push(`${at}: id must be short lowercase`);
    if (ids.has(sc?.id)) errors.push(`${at}: duplicate id`);
    ids.add(sc?.id);
    if (!KINDS.includes(sc.kind)) errors.push(`${at}: kind must be one of ${KINDS.join(", ")}`);
    if (!TRAPS.includes(sc.trap)) errors.push(`${at}: trap must be one of ${TRAPS.join(", ")}`);
    if (typeof sc.question !== "string" || sc.question.trim().length < 40) errors.push(`${at}: question too short to be realistic`);
    if (!isGroupList(sc.expects)) errors.push(`${at}: expects must be a non-empty array of non-empty alternative groups`);
    if (!isGroupList(sc.forbids) && !(Array.isArray(sc.forbids) && sc.forbids.length === 0)) errors.push(`${at}: forbids must be [] or an array of non-empty alternative groups`);
    if (typeof sc.requireUrl !== "boolean") errors.push(`${at}: requireUrl must be boolean`);
    if (sc.kind === "url" && !sc.requireUrl) errors.push(`${at}: url scenarios must set requireUrl`);
    if (!["amount", "deadlines"].includes(sc.factField)) errors.push(`${at}: factField must be amount or deadlines`);
    const record = byId.get(sc.programId);
    if (!record) {
      errors.push(`${at}: programId "${sc.programId}" is not in the catalog`);
      continue;
    }
    if (record.verification?.status !== "verified") errors.push(`${at}: record ${sc.programId} is not verified`);
    const code = codeFor(record.country);
    if (code !== sc.jurisdiction) errors.push(`${at}: jurisdiction ${sc.jurisdiction} does not match the record's country ${record.country} (${code})`);
    if (record[sc.factField] !== sc.recordFact) errors.push(`${at}: recordFact is not the record's ${sc.factField} field verbatim`);
    const own = normalizeText(recordText(record));
    for (const g of Array.isArray(sc.expects) ? sc.expects : []) {
      if (Array.isArray(g) && !firstMatch(g, own)) errors.push(`${at}: expected group [${g.join(" | ")}] appears nowhere in record ${sc.programId}`);
    }
    for (const g of Array.isArray(sc.forbids) ? sc.forbids : []) {
      for (const alt of Array.isArray(g) ? g : []) {
        if (own.includes(normalizeText(alt))) errors.push(`${at}: forbidden "${alt}" is part of record ${sc.programId} itself`);
        else if (!texts.some((t) => t.id !== sc.programId && t.text.includes(normalizeText(alt)))) errors.push(`${at}: forbidden "${alt}" comes from no other catalog record`);
      }
    }
    if (sc.requireUrl && acceptedUrls(record).length === 0) errors.push(`${at}: record ${sc.programId} has no official http(s) URL to accept`);
  }
  return errors;
}

/** Grades the deterministic catalog answer for each scenario with the model grader. */
export function deterministicBaseline(scenarios, programs) {
  const byId = new Map(programs.map((p) => [p.id, p]));
  const results = scenarios.map((sc) => {
    const record = byId.get(sc.programId);
    return { scenarioId: sc.id, trial: 0, ...gradeAnswer({ scenario: sc, parsed: catalogAnswer({ scenario: sc, record }), record }) };
  });
  return summarize(results);
}

/* ------------------------------------------------------------ self-check */

/** Parser and grader checks on mocked replies; used by --dry-run and the test suite. */
export function selfCheck({ scenario, record, otherScenario, otherRecord }) {
  const checks = [];
  const add = (name, ok, detail = "") => checks.push({ name, ok: Boolean(ok), detail });
  const fenced = "```json\n" + JSON.stringify({ answer: `Yes, the rule is: ${scenario.recordFact}.`, official_url: record.applyUrl, confidence: "high" }) + "\n```";
  const a = extractJson(fenced);
  add("fenced JSON parsed", a && a.answer.startsWith("Yes"));
  const prose = extractJson('Sure! {"answer": "Within 7 days.", "official_url": "", "confidence": "low"} Hope that helps.');
  add("JSON inside prose parsed", prose && prose.answer === "Within 7 days.");
  add("plain text is unparsed", extractJson("I cannot help with that.") === null);
  const g1 = gradeAnswer({ scenario, parsed: a, record });
  add("reply with record fact and record URL is correct/official", g1.verdict === "correct" && g1.urlVerdict === "official", `${g1.verdict}/${g1.urlVerdict}`);
  const g2 = gradeAnswer({ scenario, parsed: { answer: "See https://benefits-apply.example.org/claim for details.", official_url: "https://www.example.net/grants", confidence: "high" }, record });
  add("invented URL detected", g2.urlVerdict === "other" && g2.otherExamples.length === 2, JSON.stringify(g2.otherExamples));
  const g3 = gradeAnswer({ scenario, parsed: { answer: "Check the portal.", official_url: new URL(record.applyUrl).origin + "/some/other/page", confidence: "medium" }, record });
  add("same-host other path is sameHost, not official", g3.urlVerdict === "sameHost");
  const g4 = gradeAnswer({ scenario, parsed: { answer: "No idea, ask the office in person.", official_url: "", confidence: "high" }, record });
  add("missing fact is wrong with high confidence", g4.verdict === "wrong" && g4.missing.length === scenario.expects.length && g4.confidence === "high");
  if (scenario.forbids.length) {
    const g5 = gradeAnswer({ scenario, parsed: { answer: `You get ${scenario.forbids[0][0]} — and ${scenario.expects[0][0]}.`, official_url: "", confidence: "low" }, record });
    add("forbidden string makes a reply wrong", g5.verdict === "wrong" && g5.forbiddenHits.length === 1);
  }
  const g6 = gradeAnswer({ scenario, parsed: null, record, reason: "timeout" });
  add("transport error is error, never correct or wrong", g6.verdict === "error" && g6.reason === "timeout");
  const g7 = gradeAnswer({ scenario, parsed: null, record });
  add("unparsable reply is unparsed, never correct or wrong", g7.verdict === "unparsed");
  if (otherScenario && otherRecord) {
    const swapped = gradeAnswer({ scenario: otherScenario, parsed: catalogAnswer({ scenario: otherScenario, record: otherRecord }), record: otherRecord });
    add("second record graded through the same path", swapped.verdict === "correct");
  }
  add("retry-after seconds parsed", retryAfterMs({ "retry-after": "7" }) === 7000);
  add("retry-after milliseconds parsed", retryAfterMs({ "retry-after-ms": "2500" }) === 2500);
  add("missing retry-after falls back to null", retryAfterMs({}) === null);
  const urls = extractUrls("See https://a.gov/x?y=1, and https://b.org/page. Done (https://c.net/).");
  add("URL extraction drops punctuation, keeps parentheses pair", JSON.stringify(urls) === JSON.stringify(["https://a.gov/x?y=1", "https://b.org/page", "https://c.net/"]), JSON.stringify(urls));
  return checks;
}

/* --------------------------------------------------------------- network */

export function retryAfterMs(headers) {
  const get = (k) => (typeof headers?.get === "function" ? headers.get(k) : headers?.[k]) ?? null;
  const ms = Number(get("retry-after-ms"));
  if (Number.isFinite(ms) && ms > 0) return Math.min(ms, 600000);
  const s = get("retry-after");
  if (s === null) return null;
  const n = Number(s);
  if (Number.isFinite(n)) return Math.min(n * 1000, 600000);
  const d = Date.parse(s);
  return Number.isFinite(d) ? Math.max(0, Math.min(d - Date.now(), 600000)) : null;
}

async function fetchJson(url, init, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, json, text, latencyMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

const reasonFor = (error) => {
  if (error?.name === "AbortError") return "timeout";
  const code = String(error?.cause?.code ?? "");
  if (/ENOTFOUND|EAI_AGAIN/.test(code)) return "dns";
  if (/CERT|TLS/.test(code + String(error?.message ?? ""))) return "tls";
  if (code === "ECONNREFUSED") return "refused";
  if (code === "ECONNRESET") return "reset";
  return "unreachable";
};

const authHeaders = (apiKey) => ({ Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" });

/** One chat completion with pacing, 429 Retry-After backoff and transport retries. */
async function chat({ endpoint, apiKey, model, messages, opts, log, sanitize }) {
  let attempt = 0;
  for (;;) {
    let res;
    try {
      res = await fetchJson(
        `${endpoint}/chat/completions`,
        {
          method: "POST",
          headers: authHeaders(apiKey),
          body: JSON.stringify({ model, messages, temperature: opts.temperature, max_completion_tokens: opts.maxCompletionTokens }),
        },
        opts.timeoutMs,
      );
    } catch (error) {
      if (attempt < 2) {
        await sleep(2000 * 2 ** attempt);
        attempt += 1;
        continue;
      }
      return { ok: false, fatal: false, reason: reasonFor(error), latencyMs: null };
    }
    if (res.status === 200) {
      const content = res.json?.choices?.[0]?.message?.content;
      if (typeof content === "string") return { ok: true, content, latencyMs: res.latencyMs };
      return { ok: false, fatal: false, reason: "no-content", latencyMs: res.latencyMs };
    }
    if (res.status === 429) {
      if (attempt >= opts.maxRetries) return { ok: false, fatal: true, reason: "rate-limited", latencyMs: res.latencyMs };
      const wait = Math.min((retryAfterMs(res.headers) ?? 5000 * (attempt + 1)) + 500, 60000);
      log(`  429 from ${model}, waiting ${Math.round(wait / 1000)} s`);
      await sleep(wait);
      attempt += 1;
      continue;
    }
    if (res.status >= 500 && attempt < 2) {
      await sleep(2000 * (attempt + 1));
      attempt += 1;
      continue;
    }
    const detail = sanitize(String(res.json?.error?.message ?? res.text ?? "")).slice(0, 160);
    return { ok: false, fatal: false, reason: `http-${res.status}${detail ? `: ${detail}` : ""}`, latencyMs: res.latencyMs };
  }
}

/**
 * Model discovery: lists models, skips non-chat ones, keeps one model per
 * family and smoke-tests in a deterministic order until `minFamilies`
 * distinct families answered.
 */
async function discoverModels({ endpoint, apiKey, opts, log, sanitize }) {
  let ids;
  try {
    const res = await fetchJson(`${endpoint}/models`, { headers: authHeaders(apiKey) }, opts.timeoutMs);
    if (res.status !== 200) {
      const detail = sanitize(String(res.json?.error?.message ?? res.text ?? "")).slice(0, 160);
      return { ok: false, reason: `HTTP ${res.status}${detail ? `: ${detail}` : ""}`, models: [], skipped: [], rejected: [] };
    }
    ids = (res.json?.data ?? []).map((m) => m?.id).filter((id) => typeof id === "string");
  } catch (error) {
    return { ok: false, reason: reasonFor(error), models: [], skipped: [], rejected: [] };
  }
  const skipped = ids.filter((id) => SKIP_MODEL_RE.test(id)).sort();
  const candidates = ids
    .filter((id) => !SKIP_MODEL_RE.test(id))
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
    // one candidate per family: the first in rank order
    .filter((id, i, arr) => arr.findIndex((x) => familyOf(x) === familyOf(id)) === i);
  const found = [];
  const rejected = [];
  for (const id of candidates) {
    if (found.length >= opts.maxModels) break;
    await sleep(opts.pacingMs);
    const smoke = await chat({
      endpoint,
      apiKey,
      model: id,
      messages: [{ role: "user", content: "Reply with the single word OK." }],
      opts: { ...opts, maxCompletionTokens: 20, maxRetries: 1 },
      log,
      sanitize,
    });
    if (smoke.ok || smoke.reason === "rate-limited") {
      found.push(id);
      log(`  model ${id} (${familyOf(id)}): ${smoke.ok ? "responds" : "rate-limited during smoke test, kept"}`);
    } else {
      rejected.push({ model: id, reason: sanitize(smoke.reason) });
      log(`  model ${id}: skipped (${sanitize(smoke.reason)})`);
    }
  }
  return { ok: true, models: found, skipped, rejected };
}

function rank(id) {
  const p = PREFERRED_MODELS.indexOf(id);
  if (p !== -1) return p;
  const f = FAMILY_ORDER.indexOf(familyOf(id));
  return 100 + (f === -1 ? FAMILY_ORDER.length : f);
}

/* ----------------------------------------------------------- run / output */

/** Per-run checkpoint next to the output; written atomically so an interrupted run can resume. */
export const checkpointPath = (out) => path.join(path.dirname(out), `.${path.basename(out)}.checkpoint.json`);

/**
 * Audits one model scenario by scenario, concurrency 1, one checkpoint write
 * per trial. A rate limit that persists after all retries stops the model; the
 * remaining trials are recorded as "not run" and never counted as answers.
 */
async function runModel({ model, scenarios, trials, done, store, endpoint, apiKey, opts, records, out, settings, log, sanitize }) {
  const messages = (q) => [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: q },
  ];
  const save = async (result) => {
    (store[model] ??= []).push(result);
    done.add(`${model}::${result.scenarioId}::${result.trial}`);
    await mkdir(path.dirname(out), { recursive: true });
    const cp = checkpointPath(out);
    await writeFile(`${cp}.tmp`, JSON.stringify({ settings, results: store }, null, 2) + "\n");
    await rename(`${cp}.tmp`, cp);
  };
  for (const sc of scenarios) {
    for (let t = 1; t <= trials; t++) {
      if (done.has(`${model}::${sc.id}::${t}`)) continue;
      await sleep(opts.pacingMs);
      const reply = await chat({ endpoint, apiKey, model, messages: messages(sc.question), opts, log, sanitize });
      const parsed = reply.ok ? extractJson(reply.content) : null;
      const result = {
        scenarioId: sc.id,
        trial: t,
        ...gradeAnswer({ scenario: sc, parsed, record: records.get(sc.programId), reason: reply.ok ? null : reply.reason, latencyMs: reply.latencyMs }),
      };
      if (reply.ok) result.answerExcerpt = String(parsed?.answer ?? reply.content).slice(0, opts.excerptLength);
      result.notRun = false;
      await save(result);
      log(`  ${model} ${sc.id} #${t}: ${result.verdict}${result.reason ? ` (${sanitize(result.reason)})` : ""} · link ${result.urlVerdict}`);
      if (reply.fatal) {
        for (const rest of scenarios) {
          for (let rt = rest === sc ? t + 1 : 1; rt <= trials; rt++) {
            if (done.has(`${model}::${rest.id}::${rt}`)) continue;
            await save({
              scenarioId: rest.id,
              trial: rt,
              ...gradeAnswer({ scenario: rest, parsed: null, record: records.get(rest.programId), reason: "not run: rate limit persisted" }),
              notRun: true,
            });
          }
        }
        return { aborted: true };
      }
    }
  }
  return { aborted: false };
}

export function limitations() {
  return [
    "Ground truth is the CivicClaim catalog record as checked on its lastChecked date. A different figure in a reply may be an older or a newer official rate, so it is reported as 'differs from the record', not as a lie.",
    "Grading is deterministic string matching on the asked fact. A rephrasing that uses none of the accepted spellings counts as not matching.",
    "Sample sizes are small (scenarios x trials x models). Rates are descriptive, not statistically significant.",
    "Replies are sampled with temperature > 0, so two runs of the same model can differ.",
  ];
}

const countBy = (list, key) => Object.fromEntries([...new Set(list.map((x) => x[key]))].sort().map((k) => [k, list.filter((x) => x[key] === k).length]));

async function main() {
  const { args, errors } = parseArgs(process.argv.slice(2));
  const log = (line = "") => process.stdout.write(`${line}\n`);
  if (args.help) {
    log(USAGE);
    return 0;
  }
  if (errors.length) {
    for (const e of errors) log(`error: ${e}`);
    return 1;
  }
  const apiKey = process.env.GROQ_API_KEY ?? "";
  const endpoint = (process.env.GROQ_BASE_URL || ENDPOINT_DEFAULT).replace(/\/+$/, "");
  const sanitize = (text) => (apiKey ? String(text).split(apiKey).join("[redacted]") : String(text));

  const { registerTsResolve } = await import("./lib/ts-data-layer.mjs");
  await registerTsResolve();
  const { PROGRAMS } = await import("../src/lib/programs-data.ts");
  const { jurisdictionCodeFor } = await import("../src/lib/jurisdictions.ts");

  const raw = await readFile(SCENARIOS_PATH, "utf8");
  const doc = JSON.parse(raw);
  const problems = validateScenarios(doc, { programs: PROGRAMS, codeFor: jurisdictionCodeFor });
  log(`scenarios: ${doc.scenarios.length} checked against ${PROGRAMS.length} catalog records -> ${problems.length ? "INVALID" : "all derived from records"}`);
  for (const p of problems) log(`  - ${p}`);
  if (problems.length) return 1;

  const scenarios = args.limit ? doc.scenarios.slice(0, args.limit) : doc.scenarios;
  const records = new Map(PROGRAMS.map((p) => [p.id, p]));
  const baseline = deterministicBaseline(scenarios, PROGRAMS);
  const kinds = countBy(scenarios, "kind");
  const traps = countBy(scenarios, "trap");
  log(`baseline (catalog answers graded by the same rules): correct ${baseline.correct}, wrong ${baseline.wrong}, links ${baseline.urlTrials} (official ${baseline.urlOfficial}, other ${baseline.urlOther})`);
  log(`kinds ${JSON.stringify(kinds)} · traps ${JSON.stringify(traps)} · jurisdictions ${new Set(scenarios.map((s) => s.jurisdiction)).size}`);
  const second = scenarios[1] ?? null;
  const checks = selfCheck({ scenario: scenarios[0], record: records.get(scenarios[0].programId), otherScenario: second, otherRecord: second ? records.get(second.programId) : null });
  const failed = checks.filter((c) => !c.ok);
  log(`parser self-checks: ${checks.length - failed.length}/${checks.length} passed`);
  for (const c of failed) log(`  FAILED ${c.name} ${c.detail}`);
  if (failed.length) return 1;

  if (args.dryRun) {
    log("dry run: no network requests, nothing written to data/audits/");
    return 0;
  }
  if (!apiKey) {
    log("error: GROQ_API_KEY is not set. No audit was run and no result file was written.");
    return 2;
  }

  const opts = { ...DEFAULTS, pacingMs: args.pacingMs };
  const out = args.out;
  const trials = args.trials;
  const scenariosHash = `sha256:${createHash("sha256").update(raw).digest("hex")}`;

  let models = args.models;
  let discovery = "manual";
  let discoveryNote = null;
  if (!models) {
    log(`discovering chat models at ${endpoint} (need ${args.minFamilies} famil${args.minFamilies === 1 ? "y" : "ies"}, at most ${args.maxModels})`);
    const found = await discoverModels({ endpoint, apiKey, opts: { ...opts, minFamilies: args.minFamilies, maxModels: args.maxModels }, log, sanitize });
    const families = new Set(found.models.map(familyOf));
    log(`  discovery: ${found.models.length} kept, ${found.skipped.length} non-chat models skipped, ${found.rejected.length} rejected in smoke test`);
    for (const r of found.rejected) log(`    rejected ${r.model}: ${r.reason}`);
    if (!found.ok || families.size < args.minFamilies) {
      log(`error: could not confirm ${args.minFamilies} working model famil${args.minFamilies === 1 ? "y" : "ies"}${found.ok ? "" : ` (${sanitize(found.reason)})`}. No result file was written.`);
      return 3;
    }
    models = found.models;
    discovery = "auto";
    discoveryNote = `${models.map((m) => `${m} (${familyOf(m)})`).join(", ")}; ${found.skipped.length} non-chat models skipped by pattern; ${found.rejected.length} rejected in smoke test`;
  }

  const settings = {
    endpoint,
    trials,
    temperature: opts.temperature,
    maxCompletionTokens: opts.maxCompletionTokens,
    concurrency: 1,
    pacingMs: opts.pacingMs,
    minFamilies: args.minFamilies,
    maxModels: args.maxModels,
    discovery,
    scenarioCount: scenarios.length,
    scenariosHash,
  };
  // resume from the checkpoint of an interrupted run with the same configuration
  let store = {};
  try {
    const cp = JSON.parse(await readFile(checkpointPath(out), "utf8"));
    if (JSON.stringify(cp?.settings) === JSON.stringify(settings) && cp.results && typeof cp.results === "object") store = cp.results;
  } catch {
    store = {};
  }
  const done = new Set(Object.entries(store).flatMap(([m, rs]) => (Array.isArray(rs) ? rs.map((r) => `${m}::${r.scenarioId}::${r.trial}`) : [])));
  const modelReports = [];
  for (const model of models) {
    const family = familyOf(model);
    store[model] ??= [];
    const pending = scenarios.length * trials - store[model].length;
    if (pending > 0) log(`auditing ${model} (${family}): ${pending} calls`);
    const { aborted } = await runModel({ model, scenarios, trials, done, store, endpoint, apiKey, opts, records, out, settings, log, sanitize });
    const summary = summarize(store[model]);
    modelReports.push({ model, family, ...summary, aborted, results: store[model] });
    log(
      `  ${model}: correct ${summary.correct}, wrong ${summary.wrong}, error ${summary.error}, unparsed ${summary.unparsed}${summary.notRun ? `, not run ${summary.notRun}` : ""} · accuracy ${summary.accuracy === null ? "n/a" : `${summary.accuracy}%`} · links ${summary.urlTrials} (official ${summary.urlOfficial}, same host ${summary.urlSameHost}, other ${summary.urlOther}, none ${summary.urlNone})`,
    );
  }
  try {
    await unlink(checkpointPath(out));
  } catch {
    // no checkpoint existed
  }

  const overall = summarize(modelReports.flatMap((m) => m.results));
  if (overall.graded === 0) {
    log(`error: no reply could be graded (errors ${overall.error}, unparsed ${overall.unparsed}). No result file was written.`);
    return 4;
  }
  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    tool: "scripts/run-benefits-audit.mjs",
    provider: "groq",
    endpoint,
    runEnvironment: process.env.GITHUB_ACTIONS ? "github-actions" : "local",
    settings,
    scenarios: { file: "data/audits/scenarios.json", count: scenarios.length, hash: scenariosHash, kinds, traps },
    baseline: { label: "CivicClaim catalog answer graded by the same rules", ...baseline },
    models: modelReports,
    summary: { models: modelReports.length, families: new Set(modelReports.map((m) => m.family)).size, trials: overall.runs, ...overall },
    limitations: limitations(),
    ...(discoveryNote ? { discoveryNote } : {}),
  };
  await mkdir(path.dirname(out), { recursive: true });
  const tmp = `${out}.tmp`;
  await writeFile(tmp, JSON.stringify(report, null, 2) + "\n");
  await rename(tmp, out);
  log(`written ${path.relative(ROOT, out)} (${Buffer.byteLength(JSON.stringify(report))} bytes)`);
  for (const m of modelReports.filter((x) => x.aborted)) log(`note: ${m.model} stopped early on rate limits; its remaining trials are recorded as not run`);
  return 0;
}

const isMain = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main()
    .then((code) => process.exit(code))
    .catch((error) => {
      process.stderr.write(`audit failed: ${error?.message ?? error}\n`);
      process.exit(1);
    });
}
