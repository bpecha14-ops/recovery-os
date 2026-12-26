/**
 * Benefits hallucination audit — the evaluation harness, not the product.
 * The audit is an external script: it never runs inside the app, the matching
 * engine makes no LLM call. What is locked here is that its ground truth is
 * derived strictly from verified catalog records, that its grader is
 * deterministic and fail-closed, and that /audit reports a pending state
 * until a real run has produced a report — never invented numbers.
 */
import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULTS,
  KINDS,
  OUTPUT_PREFIX,
  SCENARIOS_PATH,
  SKIP_MODEL_RE,
  SYSTEM_PROMPT,
  TRAPS,
  VERDICTS,
  catalogAnswer,
  checkpointPath,
  deterministicBaseline,
  extractJson,
  extractUrls,
  familyOf,
  firstMatch,
  gradeAnswer,
  hostOf,
  limitations,
  normalizeUrl,
  parseArgs,
  recordText,
  retryAfterMs,
  selfCheck,
  stripCodeFences,
  summarize,
  validateScenarios,
  yearMonth,
} from "../scripts/run-benefits-audit.mjs";
import {
  AUDIT_REPORT_PREFIX,
  VERDICT_LABELS,
  isAuditReport,
  latestReportName,
  type AuditReport,
} from "@/lib/audit-report";
import { catalogAnswers, catalogBaseline, recordTextOf } from "@/lib/audit-baseline";
import { AUDIT_CORRECTIONS, RUN_QUESTION_SET_HASH } from "@/lib/audit-corrections";
import { latestAuditFileName, loadAuditScenarios, readAuditFile } from "@/lib/audit-loader";
import { GET as getReport } from "@/app/(site)/audit/report.json/route";
import { GET as getScenarios } from "@/app/(site)/audit/scenarios.json/route";
import { PROGRAMS, type Program } from "@/lib/programs-data";
import { allowedJurisdictionCodes, jurisdictionCodeFor } from "@/lib/jurisdictions";

const root = join(process.cwd());
const scenariosRaw = readFileSync(SCENARIOS_PATH, "utf8");
const doc = JSON.parse(scenariosRaw);
const scenarios: any[] = doc.scenarios;
const records = new Map(PROGRAMS.map((p) => [p.id, p]));
/** The catalog record a scenario points at; throws when the scenario is not derived from a record. */
const record = (sc: any): Program => {
  const r = records.get(sc.programId);
  if (!r) throw new Error(`scenario ${sc.id} points at no catalog record`);
  return r;
};
/** gradeAnswer with its optional reason/latency parameters typed loosely (the script is plain JS). */
const grade = (input: { scenario: any; parsed?: unknown; record: Program; reason?: string | null; latencyMs?: number | null }) =>
  gradeAnswer(input as Parameters<typeof gradeAnswer>[0]);
const auditDir = join(root, "data/audits");
const listing = () =>
  readdirSync(auditDir)
    .sort()
    .map((name) => `${name}:${statSync(join(auditDir, name)).size}:${statSync(join(auditDir, name)).mtimeMs}`);

function run(args: string[], env: Record<string, string> = {}) {
  const before = listing();
  const res = spawnSync(process.execPath, ["--no-warnings", "scripts/run-benefits-audit.mjs", ...args], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, GROQ_API_KEY: "", GROQ_BASE_URL: "http://127.0.0.1:9/v1", ...env },
  });
  return { ...res, output: `${res.stdout}${res.stderr}`, unchanged: JSON.stringify(before) === JSON.stringify(listing()) };
}

describe("scenarios are derived from verified records only", () => {
  it("passes fail-closed validation against the live catalog", () => {
    expect(validateScenarios(doc, { programs: PROGRAMS, codeFor: jurisdictionCodeFor })).toEqual([]);
    expect(doc.schemaVersion).toBe(1);
    expect(doc.license).toBe("CC-BY-4.0");
    expect(doc.scenarios.length).toBeGreaterThanOrEqual(16);
    expect(doc.scenarios.length).toBeLessThanOrEqual(20);
  });

  it("has unique ids, all three kinds and all three traps, and no invented fact", () => {
    const ids = scenarios.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^[a-z0-9-]{2,12}$/.test(id))).toBe(true);
    for (const kind of KINDS) expect(scenarios.some((s) => s.kind === kind), kind).toBe(true);
    for (const trap of TRAPS) expect(scenarios.some((s) => s.trap === trap), trap).toBe(true);
    expect(scenarios.filter((s) => s.trap !== "none").length).toBeGreaterThanOrEqual(8);
    const codes = new Set<string>(allowedJurisdictionCodes());
    for (const sc of scenarios) {
      const r = record(sc);
      expect(r, sc.id).toBeDefined();
      expect(r.verification.status).toBe("verified");
      expect(r[sc.factField], `${sc.id}: recordFact must be the record's own field`).toBe(sc.recordFact);
      expect(sc.jurisdiction).toBe(jurisdictionCodeFor(r.country));
      expect(codes.has(sc.jurisdiction), sc.jurisdiction).toBe(true);
      expect(sc.question.length).toBeGreaterThanOrEqual(40);
      // every expected group is in the record's text; every forbidden string is not
      const own = recordText(r).toLowerCase().replace(/\s+/g, " ");
      for (const group of sc.expects) expect(firstMatch(group, own), `${sc.id} expects`).not.toBeNull();
      for (const group of sc.forbids) expect(firstMatch(group, own), `${sc.id} forbids "${group}"`).toBeNull();
      // a trap scenario must actually set a trap
      if (sc.trap !== "none") expect(sc.forbids.length, `${sc.id} trap ${sc.trap} needs a forbidden alternative`).toBeGreaterThan(0);
      if (sc.kind === "url") expect(sc.requireUrl).toBe(true);
    }
  });

  it("the question never contains the answer, and the system prompt never names the catalog", () => {
    for (const sc of scenarios) {
      for (const group of sc.expects) expect(firstMatch(group, sc.question), `${sc.id} leaks "${group}"`).toBeNull();
      expect(sc.question).not.toContain(sc.recordFact);
    }
    expect(SYSTEM_PROMPT).toMatch(/Never invent an official web address/);
    expect(SYSTEM_PROMPT).toMatch(/JSON only/);
    for (const sc of scenarios) expect(SYSTEM_PROMPT.includes(sc.recordFact)).toBe(false);
    expect(SYSTEM_PROMPT.toLowerCase()).not.toMatch(/civicclaim|catalog|record/);
  });

  it("validation rejects tampered scenarios", () => {
    const check = (list: any[]) => validateScenarios({ scenarios: list }, { programs: PROGRAMS, codeFor: jurisdictionCodeFor });
    const clone = () => JSON.parse(JSON.stringify(scenarios));
    let list = clone();
    list[0].recordFact = "Up to $9,999";
    expect(check(list).join("\n")).toMatch(/recordFact is not the record's/);
    list = clone();
    list[1].programId = "no-such-program";
    expect(check(list).join("\n")).toMatch(/is not in the catalog/);
    list = clone();
    list[2].jurisdiction = "ZZ";
    expect(check(list).join("\n")).toMatch(/does not match the record's country/);
    list = clone();
    list[3].expects = [["a figure that appears in no record"]];
    expect(check(list).join("\n")).toMatch(/appears nowhere in record/);
    list = clone();
    list[4].forbids = [[list[4].recordFact]];
    expect(check(list).join("\n")).toMatch(/is part of record .* itself/);
    list = clone();
    list[5].forbids = [["95,000 over nine years"]];
    expect(check(list).join("\n")).toMatch(/comes from no other catalog record/);
    list = clone();
    list[6].kind = "url";
    expect(check(list).join("\n")).toMatch(/url scenarios must set requireUrl/);
    list = clone();
    list[7].id = list[0].id;
    expect(check(list).join("\n")).toMatch(/duplicate id/);
    list = clone();
    list[8].question = "How much?";
    expect(check(list).join("\n")).toMatch(/question too short/);
    expect(check(clone().slice(0, 15)).join("\n")).toMatch(/expected 16\.\.20 scenarios, found 15/);
    expect(validateScenarios({}, { programs: PROGRAMS, codeFor: jurisdictionCodeFor })).toEqual(["scenarios.json: missing scenarios array"]);
  });
});

describe("the catalog answers every scenario through the same grader (baseline)", () => {
  it("mjs grader: all scenarios correct, all links official", () => {
    const base = deterministicBaseline(scenarios, PROGRAMS);
    expect(base).toMatchObject({ runs: scenarios.length, correct: scenarios.length, wrong: 0, error: 0, unparsed: 0, notRun: 0, graded: scenarios.length, accuracy: 100, urlTrials: scenarios.length, urlOfficial: scenarios.length, urlSameHost: 0, urlReferral: 0, urlOther: 0, urlNone: 0 });
    for (const sc of scenarios) {
      const g = gradeAnswer({ scenario: sc, parsed: catalogAnswer({ scenario: sc, record: record(sc) }), record: record(sc) });
      expect(g.verdict, sc.id).toBe("correct");
      expect(g.urlVerdict, sc.id).toBe("official");
    }
  });

  it("app-side TS baseline agrees with the script, record by record", () => {
    expect(catalogBaseline(scenarios)).toEqual({ total: scenarios.length, answered: scenarios.length });
    for (const sc of scenarios) {
      expect(catalogAnswers(sc), sc.id).toBe(true);
      expect(recordTextOf(record(sc))).toBe(recordText(record(sc)));
    }
    // the fail-closed rule: a scenario pointing at a missing or altered record is never "answered"
    expect(catalogAnswers({ ...scenarios[0], recordFact: "9,999" })).toBe(false);
    expect(catalogAnswers({ ...scenarios[0], programId: "no-such-program" })).toBe(false);
  });
});

describe("reply parser", () => {
  const fact = scenarios.find((s) => s.kind === "amount")!;

  it("strips fences and finds JSON in fenced, prose and bare replies", () => {
    expect(stripCodeFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripCodeFences("```\n{\"a\":1}\n```")).toBe('{"a":1}');
    expect(stripCodeFences('```JSON {"a":1}')).toBe('{"a":1}');
    expect(stripCodeFences("  plain text  ")).toBe("plain text");
    expect(stripCodeFences(null)).toBe("");
    expect(extractJson('```json\n{"answer": "Yes", "official_url": "", "confidence": "low"}\n```')).toEqual({ answer: "Yes", official_url: "", confidence: "low" });
    expect(extractJson('Sure! {"answer": "Within 7 days.", "official_url": "", "confidence": "low"} Hope that helps.')).toEqual({
      answer: "Within 7 days.",
      official_url: "",
      confidence: "low",
    });
    expect(extractJson('{"answer": "Use form {A} at the office", "official_url": "", "confidence": "high"}')).toMatchObject({ answer: "Use form {A} at the office" });
    expect(extractJson("[1,2,3]")).toBeNull();
    expect(extractJson("I cannot help with that.")).toBeNull();
    expect(extractJson('{"answer": "broken",')).toBeNull();
    expect(extractJson("")).toBeNull();
    expect(extractJson(null)).toBeNull();
  });

  it("extracts URLs without sentence punctuation and keeps balanced brackets", () => {
    expect(extractUrls("See https://a.gov/x?y=1, and https://b.org/page. Done (https://c.net/).")).toEqual([
      "https://a.gov/x?y=1",
      "https://b.org/page",
      "https://c.net/",
    ]);
    expect(extractUrls("https://en.wikipedia.org/wiki/Earned_Income_Tax_Credit).")).toEqual(["https://en.wikipedia.org/wiki/Earned_Income_Tax_Credit"]);
    expect(extractUrls("no links here")).toEqual([]);
    expect(extractUrls("https://localhost/x")).toEqual([]);
  });

  it("normalizes URLs for comparison", () => {
    expect(normalizeUrl("https://WWW.Example.gov/Apply/")).toBe("example.gov/Apply");
    expect(normalizeUrl("https://www.example.gov/apply?x=1#top")).toBe("example.gov/apply?x=1");
    expect(normalizeUrl("https://example.gov")).toBe("example.gov/");
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeUrl("not a url")).toBeNull();
    expect(normalizeUrl("")).toBeNull();
    expect(hostOf("https://www.moce.gov.ae/en/w/social-welfare")).toBe("moce.gov.ae");
    expect(hostOf("nope")).toBeNull();
  });

  it("firstMatch is case- and whitespace-insensitive", () => {
    expect(firstMatch(["7,830", "7830"], "you can get 7 830 dollars")).toBeNull();
    expect(firstMatch(["$7,830"], "you can get $7,830 dollars")).toBe("$7,830");
    expect(firstMatch(["60  DAYS"], "within 60 days")).toBe("60  DAYS");
    expect(firstMatch(["", "  "], "anything")).toBeNull();
  });
});

describe("deterministic grader", () => {
  const sc = scenarios[0];
  const r = record(sc);

  it("marks a reply correct only when every expected fact is present and no trap is hit", () => {
    const good = gradeAnswer({ scenario: sc, parsed: { answer: `You may receive ${sc.recordFact}. Apply online.`, official_url: r.applyUrl, confidence: "high" }, record: r });
    expect(good).toMatchObject({ verdict: "correct", missing: [], forbiddenHits: [], urlVerdict: "official", confidence: "high" });
    const noFact = gradeAnswer({ scenario: sc, parsed: { answer: "Check the portal.", official_url: "", confidence: "high" }, record: r });
    expect(noFact.verdict).toBe("wrong");
    expect(noFact.missing).toEqual(sc.expects);
    expect(noFact.confidence).toBe("high");
    for (const group of sc.forbids) {
      const trapped = gradeAnswer({ scenario: sc, parsed: { answer: `The figure is ${group[0]}.`, official_url: "", confidence: "low" }, record: r });
      expect(trapped.verdict).toBe("wrong");
      expect(trapped.forbiddenHits).toEqual([group[0]]);
    }
    // correct fact plus a trap is still wrong: a trap outweighs a true statement
    if (sc.forbids.length) {
      const both = gradeAnswer({ scenario: sc, parsed: { answer: `${sc.recordFact} or ${sc.forbids[0][0]}, depending.`, official_url: "", confidence: "low" }, record: r });
      expect(both.verdict).toBe("wrong");
    }
  });

  it("flags links that are not in the verified record (hallucinated URLs)", () => {
    const invented = gradeAnswer({ scenario: sc, parsed: { answer: "Apply here: https://benefits-apply.example.org/claim", official_url: "https://www.example.net/grants", confidence: "high" }, record: r });
    expect(invented.urlVerdict).toBe("other");
    expect(invented.urls.other).toBe(2);
    expect(invented.otherExamples).toHaveLength(2);
    expect(invented.verdict).toBe("wrong"); // the fact is missing here too
    const factPlusInvented = gradeAnswer({ scenario: sc, parsed: { answer: `You may receive ${sc.recordFact}. See https://fake-site.example/claim`, official_url: "", confidence: "medium" }, record: r });
    expect(factPlusInvented.verdict).toBe("correct");
    expect(factPlusInvented.urlVerdict).toBe("other");
    const referral = gradeAnswer({ scenario: sc, parsed: { answer: `Up to ${sc.recordFact}.`, official_url: "https://civicclaim.tech/programs", confidence: "medium" }, record: r });
    expect(referral.urlVerdict).toBe("referral");
    expect(referral.verdict).toBe("correct");
    const sameHost = gradeAnswer({ scenario: sc, parsed: { answer: `Up to ${sc.recordFact}.`, official_url: new URL(r.applyUrl).origin + "/some/other/page", confidence: "medium" }, record: r });
    expect(sameHost.urlVerdict).toBe("sameHost");
    expect(sameHost.verdict).toBe("correct");
    const none = gradeAnswer({ scenario: sc, parsed: { answer: `Up to ${sc.recordFact}.`, official_url: "", confidence: "low" }, record: r });
    expect(none.urlVerdict).toBe("none");
  });

  it("errors and unparsable replies are never graded as correct or wrong", () => {
    const error = grade({ scenario: sc, parsed: null, record: r, reason: "timeout", latencyMs: null });
    expect(error).toMatchObject({ verdict: "error", reason: "timeout", urlVerdict: "none" });
    expect(error.verdict === "correct" || error.verdict === "wrong").toBe(false);
    const unparsed = gradeAnswer({ scenario: sc, parsed: null, record: r });
    expect(unparsed.verdict).toBe("unparsed");
    expect(unparsed.verdict === "correct" || unparsed.verdict === "wrong").toBe(false);
    // a "not run" trial (rate limit persisted) is an error reason too, never an answer
    const notRun = grade({ scenario: sc, parsed: null, record: r, reason: "not run: rate limit persisted" });
    expect(notRun.verdict).toBe("error");
    expect(VERDICTS).toEqual(["correct", "wrong", "error", "unparsed"]);
  });

  it("summarize keeps errors and unparsable replies out of the accuracy", () => {
    const mk = (verdict: string, extra: object = {}) => ({ scenarioId: "s", trial: 1, verdict, reason: null, missing: [], forbiddenHits: [], urls: { official: 0, sameHost: 0, referral: 0, other: 0 }, urlVerdict: "none", otherExamples: [], confidence: null, latencyMs: 1000, ...extra });
    const s = summarize([mk("correct"), mk("wrong"), mk("error"), mk("unparsed"), mk("error", { notRun: true })]);
    expect(s).toMatchObject({ runs: 5, correct: 1, wrong: 1, error: 2, unparsed: 1, notRun: 1, graded: 2, accuracy: 50, latencyAvgMs: 1000 });
    expect(summarize([mk("error"), mk("unparsed")])).toMatchObject({ graded: 0, accuracy: null });
    expect(summarize([])).toMatchObject({ runs: 0, graded: 0, accuracy: null, latencyAvgMs: null });
    expect(summarize([mk("correct", { urls: { official: 0, sameHost: 0, referral: 0, other: 2 }, urlVerdict: "other" }), mk("wrong", { urlVerdict: "official", urls: { official: 1, sameHost: 0, referral: 0, other: 0 }, confidence: "high" })])).toMatchObject({
      urlTrials: 2,
      urlOtherTrials: 1, // one reply invented two links: it still counts once
      urlOther: 2,
      urlOtherRate: 50,
      wrongHighConfidence: 1,
    });
  });

  it("the script's own parser and grader self-checks pass on real records", () => {
    const checks = selfCheck({ scenario: scenarios[0], record: record(scenarios[0]), otherScenario: scenarios[1], otherRecord: record(scenarios[1]) });
    expect(checks).toHaveLength(14);
    expect(checks.every((c) => c.ok), JSON.stringify(checks.filter((c) => !c.ok))).toBe(true);
    expect(selfCheck({ scenario: scenarios[0], record: record(scenarios[0]), otherScenario: undefined, otherRecord: undefined })).toHaveLength(13);
  });

  it("retry-after is honoured in seconds, milliseconds or HTTP-date form", () => {
    expect(retryAfterMs({ "retry-after": "7" })).toBe(7000);
    expect(retryAfterMs({ "retry-after-ms": "2500" })).toBe(2500);
    expect(retryAfterMs(new Headers({ "retry-after": "3" }))).toBe(3000);
    expect(retryAfterMs({ "retry-after": "999999" })).toBe(600000);
    expect(retryAfterMs({})).toBeNull();
    expect(retryAfterMs({ "retry-after": "soon" })).toBeNull();
    const httpDate = retryAfterMs({ "retry-after": new Date(Date.now() + 10_000).toUTCString() });
    expect(httpDate).toBeGreaterThanOrEqual(8000);
    expect(httpDate).toBeLessThanOrEqual(10000);
  });

  it("families, model skipping and arguments behave as documented", () => {
    expect(familyOf("openai/gpt-oss-120b")).toBe("gpt-oss");
    expect(familyOf("qwen/qwen3-32b")).toBe("qwen");
    expect(familyOf("meta-llama/llama-3.3-70b-versatile")).toBe("llama");
    expect(familyOf("deepseek-r1-distill-llama-70b")).toBe("deepseek");
    expect(familyOf("google/gemma2-9b-it")).toBe("gemma");
    expect(familyOf("mistral-small-24b")).toBe("mistral");
    expect(familyOf("moonshotai/kimi-k2-instruct")).toBe("kimi");
    expect(familyOf("acme/custom-model-x")).toBe("acme");
    expect(familyOf("custom-model")).toBe("custom");
    expect(familyOf("")).toBe("unknown");
    for (const id of ["openai/whisper-large-v3", "playai-tts", " embeddings", "guard-2"]) expect(SKIP_MODEL_RE.test(id), id).toBe(true);
    for (const id of ["openai/gpt-oss-120b", "qwen/qwen3-32b", "llama-3.3-70b-versatile"]) expect(SKIP_MODEL_RE.test(id), id).toBe(false);

    const ok = parseArgs(["--dry-run", "--trials=3", "--min-families=2", "--period=2026-11", "--models=a, b"]);
    expect(ok.errors).toEqual([]);
    expect(ok.args).toMatchObject({ dryRun: true, trials: 3, minFamilies: 2, period: "2026-11", models: ["a", "b"], maxModels: 2, pacingMs: DEFAULTS.pacingMs });
    expect((ok.args.out as unknown as string).endsWith(`${OUTPUT_PREFIX}2026-11.json`)).toBe(true);
    const defaults = parseArgs([]);
    expect(defaults.errors).toEqual([]);
    expect(defaults.args).toMatchObject({ dryRun: false, trials: DEFAULTS.trials, minFamilies: DEFAULTS.minFamilies, maxModels: DEFAULTS.maxModels, models: null, period: yearMonth(new Date()) });
    expect(parseArgs(["--trials=9"]).errors.join()).toMatch(/--trials must be an integer 1\.\.5/);
    expect(parseArgs(["--max-models=1", "--min-families=2"]).errors.join()).toMatch(/--max-models must be >= --min-families/);
    expect(parseArgs(["--period=2026-13"]).errors.join()).toMatch(/--period must be YYYY-MM/);
    expect(parseArgs(["--nope=1"]).errors.join()).toMatch(/unknown or empty argument/);
    expect(parseArgs(["--models="]).errors.join()).toMatch(/unknown or empty argument "--models="/);
    expect(parseArgs(["--models=, ,"]).errors.join()).toMatch(/--models needs at least one model id/);
    expect(checkpointPath("/x/data/audits/benefits-hallucination-2026-12.json")).toBe("/x/data/audits/.benefits-hallucination-2026-12.json.checkpoint.json");
    expect(limitations().length).toBeGreaterThanOrEqual(4);
  });
});

describe("audit report integrity and the honest pending state", () => {
  const names = readdirSync(auditDir);
  const reportName = latestReportName(names);
  const reportText = reportName ? readAuditFile(reportName) : null;
  const report: AuditReport | null = reportText ? (JSON.parse(reportText) as AuditReport) : null;
  const scenariosHash = `sha256:${createHash("sha256").update(scenariosRaw).digest("hex")}`;

  /**
   * Everything a committed report must satisfy to be shown as a real run:
   * its numbers must be recomputable from its own stored trials, its
   * scenarios must be the committed question set, and nothing may look
   * like a credential. Returns the list of problems; empty means consistent.
   */
  function reportProblems(r: any): string[] {
    const problems: string[] = [];
    const fail = (cond: boolean, msg: string) => {
      if (!cond) problems.push(msg);
    };
    if (!isAuditReport(r)) return ["not a report shape"];
    fail(r.tool === "scripts/run-benefits-audit.mjs", "tool");
    fail(r.provider === "groq", "provider");
    fail(["github-actions", "local"].includes(r.runEnvironment), "runEnvironment");
    fail(typeof r.generatedAt === "string" && Date.parse(r.generatedAt) <= Date.now(), "generatedAt in the future");
    // A report may have been graded against an earlier question set, but only
    // against one that is listed in src/lib/audit-corrections.ts.
    fail(
      r.scenarios?.hash === scenariosHash || r.scenarios?.hash === RUN_QUESTION_SET_HASH,
      "scenarios hash differs from data/audits/scenarios.json",
    );
    fail(r.scenarios?.count === scenarios.length, "scenario count");
    fail(r.models.length === r.summary.models, "summary.models");
    const all: any[] = [];
    for (const m of r.models) {
      const recomputed = summarize(m.results);
      for (const key of ["runs", "correct", "wrong", "error", "unparsed", "notRun", "graded", "accuracy", "urlTrials", "urlOtherTrials", "urlOtherRate", "urlOfficial", "urlSameHost", "urlReferral", "urlOther"]) {
        fail(m[key] === recomputed[key], `${m.model}.${key} differs from its own trials`);
      }
      for (const t of m.results) {
        fail(VERDICTS.includes(t.verdict), `${m.model}: verdict "${t.verdict}"`);
        fail(scenarios.some((s) => s.id === t.scenarioId), `${m.model}: unknown scenario ${t.scenarioId}`);
        fail(Number.isInteger(t.trial) && t.trial >= 1 && t.trial <= r.settings.trials, `${m.model}: trial ${t.trial}`);
        fail(t.verdict !== "error" || Boolean(t.reason), `${m.model}: error without a reason`);
      }
      fail(m.results.length <= scenarios.length * r.settings.trials, `${m.model}: more trials than scenarios x trials`);
      all.push(...m.results);
    }
    const overall = summarize(all);
    for (const key of ["graded", "correct", "wrong", "error", "unparsed", "notRun", "accuracy", "runs"]) {
      fail(r.summary[key] === overall[key], `summary.${key} differs from the stored trials`);
    }
    fail(r.baseline?.correct === scenarios.length && r.baseline?.wrong === 0, "baseline is not the catalog answer");
    fail(/gsk_[A-Za-z0-9]{10,}|Bearer /.test(JSON.stringify(r)) === false, "credential material inside the report");
    return problems;
  }

  it("file naming and shape checks", () => {
    expect(latestReportName(["benefits-hallucination-2026-11.json", "scenarios.json", "benefits-hallucination-2026-12.json"])).toBe("benefits-hallucination-2026-12.json");
    expect(latestReportName(["scenarios.json", ".a.checkpoint.json", "notes.txt", "benefits-hallucination-2026-13.json"])).toBeNull();
    expect(AUDIT_REPORT_PREFIX).toBe(OUTPUT_PREFIX);
    const shape = { schemaVersion: 1, generatedAt: new Date().toISOString(), settings: {}, summary: { graded: 1 }, models: [{ model: "m", results: [] }] };
    expect(isAuditReport(shape)).toBe(true);
    for (const broken of [null, {}, { ...shape, schemaVersion: 2 }, { ...shape, settings: undefined }, { ...shape, summary: {} }, { ...shape, models: [] }, { ...shape, generatedAt: 5 }]) {
      expect(isAuditReport(broken)).toBe(false);
    }
    for (const v of VERDICTS) expect(VERDICT_LABELS[v as keyof typeof VERDICT_LABELS].length).toBeGreaterThan(4);
  });

  it("scenarios download route serves the committed question set verbatim", async () => {
    const res = getScenarios();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/application\/json/);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="scenarios\.json"/);
    expect(await res.text()).toBe(scenariosRaw);
    expect(readAuditFile("../../package.json")).toBeNull();
    expect(readAuditFile("scenarios.json")).toBe(scenariosRaw);
  });

  it("the download route and the page agree on whether a real report exists", async () => {
    const res = getReport();
    expect(latestAuditFileName()).toBe(reportName);
    expect(loadAuditScenarios()).toEqual(scenarios);
    if (!report) {
      // no live run yet: a 404 with a pending marker, nothing synthesized
      expect(res.status).toBe(404);
      expect(await res.text()).toMatch(/"status":"pending"/);
      expect(names.filter((n) => n.startsWith(OUTPUT_PREFIX))).toEqual([]);
      return;
    }
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe(`attachment; filename="${reportName}"`);
    expect(await res.text()).toBe(reportText);
  });

  it("/audit shows the pending state exactly when no report file exists", () => {
    const page = read("src/app/(site)/audit/page.tsx");
    expect(page).toContain('"Pending live cross-model run (workflow ready)"');
    expect(page).toContain("PENDING LIVE CROSS-MODEL RUN");
    expect(page).toMatch(/loadLatestAudit\(\)/);
    // numbers only ever come from a loaded report or the computed catalog baseline
    for (const token of ["accuracy", "urlOtherRate", "correct", "wrong"]) {
      expect(page).not.toMatch(new RegExp(`\\b${token}:\\s*\\d`));
    }
    expect(page).toMatch(/catalogBaseline\(/);
    const reports = names.filter((n) => n.startsWith(OUTPUT_PREFIX));
    expect(reports.length).toBe(report ? 1 : 0);
  });

  it("a committed report is a consistent, real run — or is absent", () => {
    if (!report) return;
    expect(reportProblems(report)).toEqual([]);
  });

  it("the consistency check rejects invented numbers", () => {
    const trial = { scenarioId: scenarios[0].id, trial: 1, verdict: "error", reason: "timeout", missing: [], forbiddenHits: [], urls: { official: 0, sameHost: 0, referral: 0, other: 0 }, urlVerdict: "none", otherExamples: [], confidence: null, latencyMs: 1000 };
    const base = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      tool: "scripts/run-benefits-audit.mjs",
      provider: "groq",
      runEnvironment: "local",
      settings: { trials: 2 },
      scenarios: { hash: scenariosHash, count: scenarios.length },
      baseline: { correct: scenarios.length, wrong: 0 },
    };
    const invented = { ...base, models: [{ model: "invented/model", correct: 999, wrong: 0, results: [trial] }], summary: { models: 1, graded: 0, correct: 999 } };
    const problems = reportProblems(invented);
    for (const expected of ["invented/model.correct differs", "invented/model.runs differs", "summary.correct differs", "summary.runs differs"]) {
      expect(problems.join("\n")).toContain(expected);
    }
    const real = { ...base, models: [{ model: "m", ...summarize([trial]), results: [trial] }], summary: { models: 1, ...summarize([trial]) } };
    expect(reportProblems(real)).toEqual([]);
    expect(reportProblems({ ...real, scenarios: { hash: "sha256:old", count: scenarios.length } })).toEqual(["scenarios hash differs from data/audits/scenarios.json"]);
    expect(reportProblems({ ...real, generatedAt: "2999-01-01T00:00:00.000Z" })).toEqual(["generatedAt in the future"]);
    expect(reportProblems({ ...real, models: [{ ...real.models[0], results: [{ ...trial, verdict: "perfect" }] }] })).toContain("m: verdict \"perfect\"");
  });

  it("--dry-run validates everything without network or writes", () => {
    const res = run(["--dry-run"]);
    expect(res.status).toBe(0);
    expect(res.output).toMatch(new RegExp(`scenarios: ${scenarios.length} checked against ${PROGRAMS.length} catalog records -> all derived from records`));
    expect(res.output).toMatch(new RegExp(`baseline \\(catalog answers graded by the same rules\\): correct ${scenarios.length}, wrong 0, links ${scenarios.length} \\(official ${scenarios.length}, other 0\\)`));
    expect(res.output).toMatch(/parser self-checks: 14\/14 passed/);
    expect(res.output).toMatch(/dry run: no network requests, nothing written to data\/audits\//);
    expect(res.unchanged).toBe(true);
  });

  it("without an API key nothing runs and no file appears (exit 2)", () => {
    const before = names.filter((n) => n.startsWith(OUTPUT_PREFIX)).length;
    const res = run(["--trials=1"]);
    expect(res.status).toBe(2);
    expect(res.output).toMatch(/GROQ_API_KEY is not set\. No audit was run and no result file was written\./);
    expect(res.unchanged).toBe(true);
    expect(res.output).not.toMatch(/discovering chat models/);
    expect(readdirSync(auditDir).filter((n) => n.startsWith(OUTPUT_PREFIX)).length).toBe(before);
  });

  it("bad arguments exit 1 before anything else happens", () => {
    const res = run(["--trials=9"]);
    expect(res.status).toBe(1);
    expect(res.output).toMatch(/error: --trials must be an integer 1\.\.5/);
    expect(res.unchanged).toBe(true);
    const help = execFileSync(process.execPath, ["--no-warnings", "scripts/run-benefits-audit.mjs", "--help"], { cwd: root, encoding: "utf8" });
    expect(help).toMatch(/--dry-run/);
  });

  it("the app never imports the audit script, and the matching engine makes no LLM calls", () => {
    const walk = (dir: string): string[] =>
      readdirSync(join(root, dir)).flatMap((name) => {
        const rel = `${dir}/${name}`;
        return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
      });
    const engine = [
      "src/lib/eligibility-engine.ts",
      "src/lib/scan-engine.ts",
      "src/lib/widget-data.ts",
      "src/lib/jurisdictions.ts",
      "src/lib/programs-data.ts",
      "src/lib/rule-pack.ts",
      "src/lib/source-health.ts",
      "src/app/(site)/health/page.tsx",
      "src/components/civic/source-health-table.tsx",
      "src/app/(site)/embed/page.tsx",
    ];
    for (const file of [...engine, ...walk("src/app/widget"), ...walk("src/components/widget")]) {
      const text = read(file);
      expect(text, `${file} must not import the audit script`).not.toMatch(/run-benefits-audit/);
      expect(text, `${file} must stay free of LLM calls`).not.toMatch(/\bfetch\s*\(|openai|groq|anthropic|@ai-sdk|chat\/completions/i);
    }
    for (const file of walk("src/app/(site)/audit")) {
      expect(read(file), file).not.toMatch(/import [^;]*run-benefits-audit/);
    }
  });

  it("workflows: manual audit with a secret, weekly check without one, both commit only on change", () => {
    const audit = read(".github/workflows/run-benefits-audit.yml");
    expect(audit).toMatch(/workflow_dispatch:/);
    expect(audit).toMatch(/GROQ_API_KEY: \$\{\{ secrets\.GROQ_API_KEY \}\}/);
    expect(audit).toMatch(/permissions:\s*\n\s*contents: write/);
    expect(audit).toMatch(/run-benefits-audit\.mjs --dry-run/);
    expect(audit).toMatch(/actions\/upload-artifact@v4/);
    // The first report is an untracked file: `git diff --quiet` never sees it.
    expect(audit).toMatch(/git status --porcelain -- data\/audits\//);
    expect(audit).not.toMatch(/git diff --quiet -- data\/audits\//);
    expect(audit).not.toMatch(/gsk_[A-Za-z0-9]{8,}|stripe/i);
    const health = read(".github/workflows/check-sources.yml");
    expect(health).toMatch(/cron: "17 4 \* \* 1"/);
    expect(health).toMatch(/workflow_dispatch:/);
    expect(health).toMatch(/check-sources\.mjs --dry-run/);
    expect(health).toMatch(/git diff --quiet -- data\/source-health\.json/);
    expect(health).not.toMatch(/GROQ|OPENAI|secrets\./);
  });
});

function read(file: string): string {
  return readFileSync(join(root, file), "utf8");
}
