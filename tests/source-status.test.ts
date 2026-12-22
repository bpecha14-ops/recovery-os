/**
 * Source link checker: the status logic behind /health. The rule under test
 * is "never report a link as fine when it is not": a WAF 403/429, a
 * Cloudflare challenge served with HTTP 200, a 404 and a timeout must each
 * end up in their own status, and a 2xx is "ok" only when nothing above
 * applies. The request chain itself is exercised against a local HTTP server
 * (no outbound network in tests), and the committed snapshot is checked
 * against the data layer it was produced from.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join } from "node:path";
import {
  HASH_TEXT_LIMIT,
  MAX_REDIRECTS,
  STALE_AFTER_DAYS,
  STATUSES,
  classifyRequest,
  daysSince,
  hashBody,
  isStale,
  normalizeBodyText,
  reasonForError,
  summarize,
} from "../scripts/lib/source-status.mjs";
import { checkUrl, selfCheck, snapshotChanged } from "../scripts/check-sources.mjs";
import { KIND_LABELS as MJS_KIND_LABELS } from "../scripts/lib/source-entries.mjs";
import {
  KIND_LABELS as TS_KIND_LABELS,
  SOURCE_STATUSES,
  STALE_AFTER_DAYS as TS_STALE_AFTER_DAYS,
  type HealthEntry,
  type HealthSnapshot,
} from "@/lib/source-health";
import { loadSourceHealth } from "@/lib/source-health-loader";
import { PROGRAMS } from "@/lib/programs-data";
import { WORLD_COUNTRIES } from "@/lib/world-registry";
import { DATA_SOURCES } from "@/lib/data-sources";
import { programHref } from "@/lib/rights-packages";

const root = join(process.cwd());

type Classification = Parameters<typeof classifyRequest>[0];

const CASES: Array<[Classification, string, string | null]> = [
  [{ httpStatus: 200, redirects: 0, bodyStart: "snap eligibility" }, "ok", null],
  [{ httpStatus: 204, redirects: 0 }, "ok", null],
  // 301 -> 200: the chain was followed and ended on a live page
  [{ httpStatus: 200, redirects: 1, bodyStart: "moved page" }, "redirect", "redirect-1"],
  [{ httpStatus: 200, redirects: 3, bodyStart: "page" }, "redirect", "redirect-3"],
  [{ httpStatus: 403, redirects: 0 }, "bot-blocked", "http-403"],
  [{ httpStatus: 429, redirects: 0 }, "bot-blocked", "http-429"],
  // bot-protection interstitials served with HTTP 200 are not "ok"
  [{ httpStatus: 200, redirects: 0, bodyStart: "just a moment..." }, "bot-blocked", "challenge-page"],
  [{ httpStatus: 200, redirects: 0, bodyStart: "attention required! | cloudflare" }, "bot-blocked", "challenge-page"],
  [{ httpStatus: 200, redirects: 0, bodyStart: "", rawStart: "<script>window.cf_chl_opt = {}</script>" }, "bot-blocked", "challenge-page"],
  // an Incapsula page can be a bare iframe shell: no visible text, only markup
  [
    { httpStatus: 200, redirects: 0, bodyStart: "", rawStart: '<html><body><iframe id="main-iframe" src="/_incapsula_resource?swudnsai=31&xinfo=1"></iframe></body></html>' },
    "bot-blocked",
    "challenge-page",
  ],
  // a JS verification notice served as 200 (observed on leap.gov.gh)
  [
    { httpStatus: 200, redirects: 0, bodyStart: "one moment, please... loader please wait while your request is being verified" },
    "bot-blocked",
    "challenge-page",
  ],
  // a 2xx that carried no readable page is not ok: nothing could be checked
  [{ httpStatus: 200, redirects: 0, bodyStart: "" }, "unreachable", "empty-page"],
  [{ httpStatus: 200, redirects: 1, bodyStart: "" }, "unreachable", "empty-page"],
  // a vendor word far down a long real page is not a challenge; a page with text is not empty
  [{ httpStatus: 200, redirects: 0, bodyStart: "snap eligibility", rawStart: "<html><body>snap eligibility</body></html>" }, "ok", null],
  [{ httpStatus: 404, redirects: 0 }, "not-found", "http-404"],
  [{ httpStatus: 410, redirects: 0 }, "not-found", "http-410"],
  [{ httpStatus: 401, redirects: 0 }, "client-error", "http-401"],
  [{ httpStatus: 418, redirects: 0 }, "client-error", "http-418"],
  [{ httpStatus: 500, redirects: 0 }, "server-error", "http-500"],
  [{ httpStatus: 503, redirects: 0 }, "server-error", "http-503"],
  // still on a 3xx after the redirect budget: reported as a redirect, never as ok
  [{ httpStatus: 301, redirects: 6, loop: true }, "redirect", "redirect-limit"],
  [{ httpStatus: null, redirects: 0 }, "unreachable", "no-response"],
  [
    { httpStatus: null, redirects: 0, error: Object.assign(new Error("aborted"), { name: "AbortError" }) },
    "unreachable",
    "timeout",
  ],
  [{ httpStatus: 199, redirects: 0 }, "unreachable", "http-199"],
];

describe("classifier reports each outcome honestly", () => {
  for (const [input, status, reason] of CASES) {
    it(`${input.httpStatus ?? "no response"}${input.error ? " + " + input.error.name : ""}${input.bodyStart ? ` "${input.bodyStart}"` : ""} -> ${status}`, () => {
      const out = classifyRequest(input);
      expect(out.status).toBe(status);
      expect(out.reason).toBe(reason);
      expect(STATUSES).toContain(out.status);
    });
  }

  it("nothing but a clean 2xx is ever reported ok", () => {
    const neverOk = [null, 100, 199, 300, 301, 399, 400, 403, 429, 499, 500, 599, 600];
    for (const code of neverOk) {
      expect(classifyRequest({ httpStatus: code, redirects: 0 }).status, `code ${code}`).not.toBe("ok");
    }
    // a 200 whose body carries visible text, and nothing else, is ok
    expect(classifyRequest({ httpStatus: 200, redirects: 0, bodyStart: "snap eligibility" })).toEqual({ status: "ok", reason: null });
    expect(classifyRequest({ httpStatus: 200, redirects: 0, bodyStart: "" })).toEqual({ status: "unreachable", reason: "empty-page" });
  });

  it("transport errors map to their documented reason", () => {
    const err = (name: string, code?: string) =>
      Object.assign(new Error("x"), { name, ...(code ? { cause: { code } } : {}) });
    expect(reasonForError(err("TimeoutError"))).toBe("timeout");
    expect(reasonForError(err("Error", "UND_ERR_CONNECT_TIMEOUT"))).toBe("timeout");
    expect(reasonForError(err("Error", "ETIMEDOUT"))).toBe("timeout");
    expect(reasonForError(err("Error", "ENOTFOUND"))).toBe("dns");
    expect(reasonForError(err("Error", "EAI_AGAIN"))).toBe("dns");
    expect(reasonForError(err("Error", "ERR_TLS_CERT_ALTNAME_INVALID"))).toBe("tls");
    expect(reasonForError(err("Error", "CERT_HAS_EXPIRED"))).toBe("tls");
    expect(reasonForError(err("Error", "ECONNREFUSED"))).toBe("refused");
    expect(reasonForError(err("Error", "ECONNRESET"))).toBe("reset");
    expect(reasonForError(err("Error", "ERR_INVALID_URL"))).toBe("invalid-url");
    expect(reasonForError(err("Error", "E SOMETHING_ELSE".replace(" ", "")))).toBe("error");
    expect(reasonForError(null)).toBe("error");
    // a transport error wins over any status: the page was not really fetched
    expect(classifyRequest({ httpStatus: 200, redirects: 0, error: err("TimeoutError") })).toEqual({
      status: "unreachable",
      reason: "timeout",
    });
  });

  it("body normalization ignores markup and cosmetics; the hash follows visible text only", () => {
    const page =
      "<html><head><style>.a{}</style><script>track(1)</script></head><body><h1>Snap&nbsp;eligibility &amp; limits</h1><!-- note --><p>Income&#32;limits&#32;apply.</p></body></html>";
    expect(normalizeBodyText(page)).toBe("Snap eligibility & limits Income limits apply.");
    const a = hashBody(page);
    const cosmetic = hashBody(
      "<html><!-- another --><script>track(2)</script><body>\n\n<h1> Snap  eligibility &amp; limits</h1><noscript>x</noscript><p>Income&#32;limits&#32;apply.</p></body>",
    );
    const changed = hashBody(page.replace("apply", "do not apply"));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(cosmetic).toBe(a);
    expect(changed).not.toBe(a);
    expect(hashBody("")).toBeNull();
    expect(hashBody("<html><body><br/></body></html>")).toBeNull();
    // text beyond the cap is ignored
    const head = "x".repeat(HASH_TEXT_LIMIT);
    expect(hashBody(`${head}alpha`)).toBe(hashBody(`${head}beta`));
    expect(hashBody(`${head}alpha`)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("stale means strictly older than 90 days", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(daysSince("2026-09-21T12:00:00Z", now)).toBe(90);
    expect(daysSince("2026-09-20T12:00:00Z", now)).toBe(91);
    expect(daysSince("not a date", now)).toBeNull();
    expect(isStale("2026-09-21T12:00:00Z", now)).toBe(false);
    expect(isStale("2026-09-20T12:00:00Z", now)).toBe(true);
    expect(isStale("not a date", now)).toBe(false);
  });

  it("summary counts entries, not URLs, and flags changed hashes and stale records", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    const entry = (e: Partial<HealthEntry>): HealthEntry => ({
      id: "x",
      kind: "program-source",
      title: "t",
      operator: null,
      jurisdiction: "US",
      url: "https://a.example/",
      programPath: null,
      checkedAt: "2026-12-11",
      status: "ok",
      reason: null,
      httpStatus: 200,
      finalUrl: null,
      redirects: [],
      contentHash: "h1",
      previousHash: null,
      hashChanged: false,
      ...e,
    });
    const s = summarize(
      [
        entry({ id: "a" }),
        entry({ id: "b", kind: "registry-source", status: "redirect", httpStatus: 200 }),
        entry({ id: "c", status: "bot-blocked", httpStatus: 403, checkedAt: null }),
        entry({ id: "d", status: "not-found", httpStatus: 404, checkedAt: "2026-08-01" }),
        entry({ id: "e", status: "unreachable", httpStatus: null, hashChanged: true, previousHash: "h0", contentHash: "h2" }),
        entry({ id: "f", status: "unreachable", httpStatus: null }),
      ],
      now,
    );
    expect(s.total).toBe(6);
    expect(s.reachable).toBe(2);
    expect(s.ok).toBe(1);
    expect(s.redirect).toBe(1);
    expect(s.botBlocked).toBe(1);
    expect(s.notFound).toBe(1);
    expect(s.broken).toBe(1);
    expect(s.unreachable).toBe(2);
    expect(s.changedHashes).toBe(1);
    expect(s.stale).toBe(1);
    expect(s.withCheckDate).toBe(5);
    expect(s.byStatus).toEqual({ ok: 1, redirect: 1, "bot-blocked": 1, "not-found": 1, "client-error": 0, "server-error": 0, unreachable: 2 });
    expect(s.byKind["program-source"]).toMatchObject({ total: 5, ok: 1, unreachable: 2 });
    expect(s.byKind["registry-source"]).toMatchObject({ total: 1, redirect: 1 });
  });

  it("app copy and the script agree on statuses, labels and the stale window", () => {
    expect([...SOURCE_STATUSES]).toEqual(STATUSES);
    expect(TS_STALE_AFTER_DAYS).toBe(STALE_AFTER_DAYS);
    expect(TS_KIND_LABELS).toEqual(MJS_KIND_LABELS);
    for (const iso of ["2026-12-11", "2026-09-20", "2026-01-01"]) {
      expect(daysSince(iso, new Date("2026-12-20T12:00:00Z"))).toBeGreaterThanOrEqual(0);
    }
    expect(MAX_REDIRECTS).toBe(6);
  });

  it("the script's offline self-check still passes", () => {
    expect(() => selfCheck()).not.toThrow();
  });
});

describe("request chain against a local server", () => {
  let server: Server;
  let base: string;
  let okBody = "<html><body><h1>Snap eligibility</h1><p>Income limits apply.</p></body></html>";
  let okBody2 = "";

  const handler = (req: IncomingMessage, res: ServerResponse) => {
    const path = new URL(req.url ?? "/", "http://local").pathname;
    switch (path) {
      case "/ok":
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(okBody);
        break;
      case "/ok2":
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(okBody2);
        break;
      case "/moved":
        res.writeHead(301, { location: "/ok" });
        res.end();
        break;
      case "/chain":
        res.writeHead(302, { location: "/moved" });
        res.end();
        break;
      case "/blocked":
        res.writeHead(403);
        res.end("Forbidden");
        break;
      case "/limited":
        res.writeHead(429, { "retry-after": "30" });
        res.end();
        break;
      case "/gone":
        res.writeHead(404);
        res.end("Not here");
        break;
      case "/boom":
        res.writeHead(500);
        res.end();
        break;
      case "/challenge":
        res.writeHead(200, { "content-type": "text/html" });
        res.end("<html><head><title>Just a moment...</title></head><body>Enable JavaScript and cookies to continue</body></html>");
        break;
      case "/shell":
        // Imperva Incapsula as served to this checker on treasury.gov.ph: HTTP 200, no visible text
        res.writeHead(200, { "content-type": "text/html" });
        res.end(
          '<html style="height:100%"><head><META NAME="ROBOTS" CONTENT="NOINDEX, NOFOLLOW"></head><body style="margin:0px;height:100%"><iframe id="main-iframe" src="/_Incapsula_Resource?SWUDNSAI=31&xinfo=53-1&incident_id=4460004490&edet=12&cinfo=04000000"></iframe></body></html>',
        );
        break;
      case "/verifying":
        res.writeHead(200, { "content-type": "text/html" });
        res.end("<html><head><title>One moment, please...</title></head><body>Loader Please wait while your request is being verified...</body></html>");
        break;
      case "/empty":
        res.writeHead(200, { "content-type": "text/html" });
        res.end("");
        break;
      case "/loop":
        res.writeHead(301, { location: "/loop" });
        res.end();
        break;
      case "/hang":
        break; // never answers
      default:
        if (path.startsWith("/hop/")) {
          res.writeHead(301, { location: `/hop/${Number(path.slice(5)) + 1}` });
          res.end();
          return;
        }
        res.writeHead(200);
        res.end("ok");
    }
  };

  beforeAll(async () => {
    server = createServer(handler);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no port");
    base = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("a clean 200 is ok, with a content hash", async () => {
    const r = await checkUrl(`${base}/ok`, 3000);
    expect(r.status).toBe("ok");
    expect(r.reason).toBeNull();
    expect(r.httpStatus).toBe(200);
    expect(r.finalUrl).toBeNull();
    expect(r.redirects).toEqual([]);
    expect(r.contentHash).toBe(hashBody(okBody));
  });

  it("301 -> 200 is a redirect whose final page is hashed (not ok, not not-found)", async () => {
    const r = await checkUrl(`${base}/moved`, 3000);
    expect(r.status).toBe("redirect");
    expect(r.reason).toBe("redirect-1");
    expect(r.httpStatus).toBe(200);
    expect(r.finalUrl).toBe(`${base}/ok`);
    expect(r.redirects).toEqual([{ from: `${base}/moved`, status: 301, to: `${base}/ok` }]);
    expect(r.contentHash).toBe(hashBody(okBody));
    const chain = await checkUrl(`${base}/chain`, 3000);
    expect(chain.reason).toBe("redirect-2");
    expect(chain.redirects.map((h) => h.status)).toEqual([302, 301]);
  });

  it("403 / 429 / 404 / 500 keep their own status and carry no content hash", async () => {
    const blocked = await checkUrl(`${base}/blocked`, 3000);
    expect(blocked).toMatchObject({ status: "bot-blocked", reason: "http-403", httpStatus: 403, contentHash: null });
    const limited = await checkUrl(`${base}/limited`, 3000);
    expect(limited).toMatchObject({ status: "bot-blocked", reason: "http-429", httpStatus: 429 });
    const gone = await checkUrl(`${base}/gone`, 3000);
    expect(gone).toMatchObject({ status: "not-found", reason: "http-404", httpStatus: 404 });
    const boom = await checkUrl(`${base}/boom`, 3000);
    expect(boom).toMatchObject({ status: "server-error", reason: "http-500", httpStatus: 500 });
  });

  it("a bot-protection page served as 200 is not ok", async () => {
    const r = await checkUrl(`${base}/challenge`, 3000);
    expect(r.status).toBe("bot-blocked");
    expect(r.reason).toBe("challenge-page");
    expect(r.httpStatus).toBe(200);
    expect(r.contentHash).toBeNull();
  });

  it("an interstitial that is only markup, or a verification notice, is bot-blocked too", async () => {
    const shell = await checkUrl(`${base}/shell`, 3000);
    expect(shell).toMatchObject({ status: "bot-blocked", reason: "challenge-page", httpStatus: 200, contentHash: null });
    const notice = await checkUrl(`${base}/verifying`, 3000);
    expect(notice).toMatchObject({ status: "bot-blocked", reason: "challenge-page", httpStatus: 200, contentHash: null });
  });

  it("a 200 with no readable page is unreachable, never ok and never hashed", async () => {
    const r = await checkUrl(`${base}/empty`, 3000);
    expect(r).toMatchObject({ status: "unreachable", reason: "empty-page", httpStatus: 200, contentHash: null });
  });

  it("redirect loops and over-long chains stop and are reported as redirects", async () => {
    const self = await checkUrl(`${base}/loop`, 3000);
    expect(self.status).toBe("redirect");
    expect(self.reason).toBe("redirect-limit");
    expect(self.redirects).toEqual([]);
    const long = await checkUrl(`${base}/hop/0`, 3000);
    expect(long.status).toBe("redirect");
    expect(long.reason).toBe("redirect-limit");
    expect(long.redirects).toHaveLength(MAX_REDIRECTS);
    expect(long.httpStatus).toBe(301);
  });

  it("a timeout is unreachable with reason timeout, never ok", async () => {
    const r = await checkUrl(`${base}/hang`, 250);
    expect(r.status).toBe("unreachable");
    expect(r.reason).toBe("timeout");
    expect(r.httpStatus).toBeNull();
    expect(r.contentHash).toBeNull();
    expect(r.ms).toBeGreaterThanOrEqual(250);
  });

  it("a changed visible body changes the hash; cosmetic changes do not", async () => {
    const before = await checkUrl(`${base}/ok`, 3000);
    okBody = "<html><!-- v2 --><script>track(9)</script><body>\n  <h1>Snap eligibility</h1> <p>Income limits apply.</p></body></html>";
    const cosmetic = await checkUrl(`${base}/ok`, 3000);
    expect(cosmetic.contentHash).toBe(before.contentHash);
    okBody = "<html><body><h1>Snap eligibility</h1><p>Income limits do not apply.</p></body></html>";
    const changed = await checkUrl(`${base}/ok`, 3000);
    expect(changed.contentHash).not.toBe(before.contentHash);
    expect(changed.contentHash).toMatch(/^[0-9a-f]{64}$/);
    okBody2 = "<html><body>Other page</body></html>";
    const other = await checkUrl(`${base}/ok2`, 3000);
    expect(other.contentHash).not.toBe(changed.contentHash);
  });

  it("snapshotChanged reacts to status, final URL and hash only", () => {
    const entry = (e: Partial<HealthEntry>): HealthEntry => ({
      id: "a",
      kind: "program-source",
      title: "t",
      operator: null,
      jurisdiction: "US",
      url: "https://a.example/",
      programPath: null,
      checkedAt: "2026-12-11",
      status: "ok",
      reason: null,
      httpStatus: 200,
      finalUrl: null,
      redirects: [],
      contentHash: "h1",
      previousHash: null,
      hashChanged: false,
      ...e,
    });
    const prev = { generatedAt: "x", entries: [entry({})] };
    expect(snapshotChanged(null, [entry({})])).toBe(true);
    expect(snapshotChanged(prev, [entry({})])).toBe(false);
    expect(snapshotChanged(prev, [entry({ title: "renamed", ms: 9 } as Partial<HealthEntry>)])).toBe(false);
    expect(snapshotChanged(prev, [entry({ status: "not-found", httpStatus: 404 })])).toBe(true);
    expect(snapshotChanged(prev, [entry({ contentHash: "h2" })])).toBe(true);
    expect(snapshotChanged(prev, [entry({ finalUrl: "https://b.example/" })])).toBe(true);
    expect(snapshotChanged(prev, [entry({}), entry({ id: "b" })])).toBe(true);
  });
});

describe("committed snapshot matches the data layer it came from", () => {
  const snap: HealthSnapshot | null = JSON.parse(readFileSync(join(root, "data/source-health.json"), "utf8"));

  it("loads through the app loader and carries the documented header", () => {
    const loaded = loadSourceHealth();
    expect(loaded).not.toBeNull();
    expect(loaded?.generatedAt).toBe(snap?.generatedAt);
    expect(snap?.schemaVersion).toBe(1);
    expect(snap?.tool).toBe("scripts/check-sources.mjs");
    expect(["local", "github-actions"]).toContain(snap?.runEnvironment);
    expect(snap?.settings).toEqual({ concurrency: 4, timeoutMs: 12000, staleAfterDays: 90 });
    expect(Date.parse(snap?.generatedAt ?? "") <= Date.now()).toBe(true);
  });

  it("its summary is exactly what summarize() computes from its entries", () => {
    const recomputed = summarize(snap!.entries, new Date(snap!.generatedAt));
    expect(snap!.summary).toEqual({ ...recomputed, uniqueUrls: new Set(snap!.entries.map((e) => e.url)).size });
  });

  it("no entry claims more than its HTTP result supports", () => {
    for (const e of snap!.entries) {
      expect(STATUSES, e.id).toContain(e.status);
      expect(e.url).toMatch(/^https:\/\//);
      if (e.status === "ok") {
        expect(e.httpStatus, `${e.id} ok needs a 2xx`).toBeGreaterThanOrEqual(200);
        expect(e.httpStatus, `${e.id} ok needs a 2xx`).toBeLessThan(300);
        expect(e.reason, `${e.id} ok has no redirect reason`).toBeNull();
      }
      if (e.status === "redirect") expect(e.reason).toMatch(/^(redirect-\d+|redirect-limit|open-redirect)$/);
      if (e.status === "bot-blocked") {
        expect(["http-403", "http-429", "challenge-page"]).toContain(e.reason);
        if (e.reason === "challenge-page") expect(e.httpStatus).toBe(200);
        else expect(e.httpStatus).toBe(Number(e.reason?.slice(5)));
      }
      if (e.status === "not-found") expect([404, 410]).toContain(e.httpStatus);
      if (e.status === "unreachable") {
        expect(e.contentHash).toBeNull();
        // no response, or a 2xx that carried no readable page
        if (e.reason === "empty-page") expect(e.httpStatus).toBeGreaterThanOrEqual(200);
        else expect(e.httpStatus).toBeNull();
      }
      const hashable = e.status === "ok" || e.status === "redirect";
      if (hashable) expect(e.contentHash).toMatch(/^[0-9a-f]{64}$/);
      else expect(e.contentHash).toBeNull();
      // a hash change needs a previous and a current hash that differ
      if (e.hashChanged) {
        expect(e.previousHash).toBeTruthy();
        expect(e.previousHash).not.toBe(e.contentHash);
      }
    }
  });

  it("covers exactly the links the data layer ships today, under the same ids", () => {
    const expected = new Map<string, string>();
    for (const p of PROGRAMS) {
      expected.set(`program:${p.id}:source`, p.sourceUrl);
      expected.set(`program:${p.id}:apply`, p.applyUrl);
    }
    for (const c of WORLD_COUNTRIES) for (const s of c.sources ?? []) expected.set(`registry:${c.code}:${s.id}`, s.url);
    for (const s of DATA_SOURCES) expected.set(`catalog:${s.id}`, s.url);
    expect(new Set(snap!.entries.map((e) => e.id))).toEqual(new Set(expected.keys()));
    for (const e of snap!.entries) expect(e.url, e.id).toBe(expected.get(e.id));
    for (const e of snap!.entries) {
      if (e.kind === "program-source" || e.kind === "program-apply") {
        const p = PROGRAMS.find((x) => x.id === e.id.split(":")[1]);
        expect(e.programPath, e.id).toBe(programHref(p!));
        expect(e.checkedAt, e.id).toBe(p!.verification.lastChecked);
      } else {
        expect(e.checkedAt, e.id).toBeNull();
      }
    }
  });

  it("the registry is checked source by source, never summarized as a country", () => {
    const registry = snap!.entries.filter((e) => e.kind === "registry-source");
    expect(registry).toHaveLength(WORLD_COUNTRIES.flatMap((c) => c.sources ?? []).length);
    expect(registry.length).toBeGreaterThan(50);
    // every registry URL was requested: none is left without a status
    expect(registry.every((e) => STATUSES.includes(e.status))).toBe(true);
  });

  it("--dry-run lists the same entries and writes nothing", () => {
    const file = join(root, "data/source-health.json");
    const before = statSync(file);
    const out = execFileSync(process.execPath, ["--no-warnings", "scripts/check-sources.mjs", "--dry-run"], {
      cwd: root,
      encoding: "utf8",
    });
    const total = Number(out.match(/entries: (\d+) \(unique URLs: (\d+)\)/)?.[1]);
    const unique = Number(out.match(/unique URLs: (\d+)\)/)?.[1]);
    const registry = Number(out.match(/World Library registry sources: (\d+)/)?.[1]);
    expect(out).toMatch(/dry run: no network requests, nothing written/);
    expect(out).toMatch(/classifier self-check: 16\/16/);
    expect(total).toBe(snap!.entries.length);
    expect(unique).toBe(snap!.summary.uniqueUrls);
    expect(registry).toBe(snap!.entries.filter((e) => e.kind === "registry-source").length);
    for (const [kind, n] of Object.entries(JSON.parse(out.match(/by kind: (\{.*\})/)?.[1] ?? "{}") as Record<string, number>)) {
      expect(snap!.entries.filter((e) => e.kind === kind).length, kind).toBe(n);
    }
    const after = statSync(file);
    expect([after.size, after.mtimeMs]).toEqual([before.size, before.mtimeMs]);
  });

  it("bad arguments exit 1 without touching the network", () => {
    for (const arg of ["--concurrency=99", "--timeout=10", "--nope=1"]) {
      expect(() =>
        execFileSync(process.execPath, ["--no-warnings", "scripts/check-sources.mjs", arg], { cwd: root, stdio: "pipe" }),
      ).toThrow();
    }
  });
});
