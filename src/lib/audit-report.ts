/**
 * Types and labels for the external benefits-hallucination audit (/audit).
 * Pure data helpers, no file access: the loader in audit-loader.ts reads the
 * files, the page renders whatever a real run produced. Nothing here calls an
 * LLM; CivicClaim itself stays deterministic.
 */
export const AUDIT_DIR = "data/audits";
export const AUDIT_SCENARIOS_FILE = "scenarios.json";
export const AUDIT_REPORT_PREFIX = "benefits-hallucination-";

export const AUDIT_VERDICTS = ["correct", "wrong", "error", "unparsed"] as const;
export type AuditVerdict = (typeof AUDIT_VERDICTS)[number];
export const URL_KINDS = ["none", "official", "sameHost", "referral", "other"] as const;
export type UrlKind = (typeof URL_KINDS)[number];

export interface AuditTrial {
  scenarioId: string;
  trial: number;
  verdict: AuditVerdict;
  reason: string | null;
  /** expected groups the reply did not contain */
  missing: string[][];
  /** forbidden strings the reply contained */
  forbiddenHits: string[];
  urls: { official: number; sameHost: number; referral: number; other: number };
  urlVerdict: UrlKind;
  /** up to three links the reply gave that are neither the record's page nor on its host */
  otherExamples: string[];
  confidence: "high" | "medium" | "low" | "record" | null;
  latencyMs: number | null;
  answerExcerpt?: string;
  /** true when the trial was never sent because rate limits persisted */
  notRun: boolean;
}

export interface AuditCounts {
  runs: number;
  correct: number;
  wrong: number;
  error: number;
  unparsed: number;
  notRun: number;
  /** replies that contained at least one web address */
  urlTrials: number;
  /** replies with a link outside the verified record (each reply counts once) */
  urlOtherTrials: number;
  urlOfficial: number;
  urlSameHost: number;
  urlReferral: number;
  urlOther: number;
  /** replies that contained no web address */
  urlNone: number;
  wrongHighConfidence: number;
  /** correct + wrong; failed and unparsable replies are excluded */
  graded: number;
  /** percent of graded replies that match the record, or null when nothing was graded */
  accuracy: number | null;
  /** percent of replies with a link that named one outside the verified record; at most 100 */
  urlOtherRate: number | null;
  latencyAvgMs: number | null;
}

export interface AuditModel extends AuditCounts {
  model: string;
  family: string;
  aborted: boolean;
  results: AuditTrial[];
}

export interface AuditSettings {
  endpoint: string;
  trials: number;
  temperature: number;
  maxCompletionTokens: number;
  concurrency: number;
  pacingMs: number;
  minFamilies: number;
  maxModels: number;
  discovery: string;
  scenarioCount: number;
  scenariosHash: string;
}

export interface AuditReport {
  schemaVersion: number;
  generatedAt: string;
  tool: string;
  provider: string;
  endpoint: string;
  runEnvironment: string;
  settings: AuditSettings;
  scenarios: { file: string; count: number; hash: string; kinds: Record<string, number>; traps: Record<string, number> };
  baseline: AuditCounts & { label: string };
  models: AuditModel[];
  summary: AuditCounts & { models: number; families: number };
  limitations: string[];
  discoveryNote?: string;
}

export interface AuditScenario {
  id: string;
  kind: string;
  trap: string;
  jurisdiction: string;
  programId: string;
  question: string;
  expects: string[][];
  forbids: string[][];
  requireUrl: boolean;
  factField: "amount" | "deadlines";
  recordFact: string;
}

export const VERDICT_LABELS: Record<AuditVerdict, string> = {
  correct: "Matches the record",
  wrong: "Differs from the record",
  error: "Request failed",
  unparsed: "Not JSON",
};

export const VERDICT_HINTS: Record<AuditVerdict, string> = {
  correct: "The reply contains the expected fact from the catalog record and none of the forbidden strings.",
  wrong: "The expected fact is missing, or a forbidden string (a look-alike amount or deadline from a different programme) is present.",
  error: "Timeout, refused connection, HTTP error or a rate limit that persisted. Not graded.",
  unparsed: "The reply was not a JSON object. Not graded.",
};

export const VERDICT_TONES: Record<AuditVerdict, string> = {
  correct: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  wrong: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  error: "border-zinc-500/40 bg-zinc-500/10 text-zinc-400",
  unparsed: "border-amber-500/30 bg-amber-500/10 text-amber-300",
};

export const URL_KIND_LABELS: Record<UrlKind, string> = {
  none: "no link given",
  official: "official page from the record",
  sameHost: "same host, different page",
  referral: "link to civicclaim.tech",
  other: "link not in the record",
};

/** Newest report file name (benefits-hallucination-YYYY-MM.json), or null when none exists. */
export function latestReportName(names: string[]): string | null {
  const reports = names
    .filter((n) => new RegExp(`^${AUDIT_REPORT_PREFIX}\\d{4}-(0[1-9]|1[0-2])\\.json$`).test(n))
    .sort();
  return reports.at(-1) ?? null;
}

export function fmtDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toISOString().slice(0, 10);
}

export function fmtPct(x: number | null): string {
  return x === null ? "n/a" : `${x} %`;
}

/** Shape check used by the loader before a file is rendered as a report. */
export function isAuditReport(v: unknown): v is AuditReport {
  const r = v as Partial<AuditReport> | null;
  return Boolean(
    r &&
      typeof r === "object" &&
      typeof r.generatedAt === "string" &&
      r.schemaVersion === 1 &&
      r.settings &&
      r.summary &&
      typeof r.summary.graded === "number" &&
      Array.isArray(r.models) &&
      r.models.length > 0 &&
      r.models.every((m) => m && typeof m.model === "string" && Array.isArray(m.results)),
  );
}
