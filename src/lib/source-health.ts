/**
 * Types and labels of the source-health snapshot that /health renders
 * (written by scripts/check-sources.mjs, weekly from GitHub Actions). This
 * module stays free of Node imports because the client-side table imports
 * it; the file read lives in src/lib/source-health-loader.ts.
 */


/** Mirror of scripts/lib/source-status.mjs — keep in sync (tests enforce). */
export const SOURCE_STATUSES = [
  "ok",
  "redirect",
  "bot-blocked",
  "not-found",
  "client-error",
  "server-error",
  "unreachable",
] as const;

export type SourceStatus = (typeof SOURCE_STATUSES)[number];

export const STALE_AFTER_DAYS = 90;

export const KIND_LABELS: Record<string, string> = {
  "program-source": "Program source",
  "program-apply": "Program application page",
  "registry-source": "World Library registry",
  "catalog-source": "Open data source",
};

export interface HealthEntry {
  id: string;
  kind: string;
  title: string;
  operator: string | null;
  jurisdiction: string;
  url: string;
  programPath: string | null;
  /** date the data-layer record was last verified; null for registry/catalog entries */
  checkedAt: string | null;
  status: SourceStatus;
  reason: string | null;
  httpStatus: number | null;
  finalUrl: string | null;
  redirects: Array<{ from: string; status: number; to: string }>;
  contentHash: string | null;
  previousHash: string | null;
  hashChanged: boolean;
}

export interface HealthSummary {
  total: number;
  uniqueUrls?: number;
  reachable: number;
  ok: number;
  redirect: number;
  botBlocked: number;
  notFound: number;
  clientError: number;
  serverError: number;
  broken: number;
  unreachable: number;
  changedHashes: number;
  stale: number;
  withCheckDate: number;
}

export interface HealthSnapshot {
  schemaVersion: number;
  generatedAt: string;
  tool: string;
  runEnvironment?: "github-actions" | "local";
  settings: { concurrency: number; timeoutMs: number; staleAfterDays: number };
  summary: HealthSummary;
  entries: HealthEntry[];
}

/** Whole days from `isoDate` to `reference` (the snapshot date, never "now"). */
export function daysSince(isoDate: string, reference: string): number {
  const t = Date.parse(isoDate);
  const r = Date.parse(reference);
  if (Number.isNaN(t) || Number.isNaN(r)) return 0;
  return Math.floor((r - t) / 86_400_000);
}

export const STATUS_LABELS: Record<SourceStatus, string> = {
  ok: "OK",
  redirect: "Redirect",
  "bot-blocked": "Bot-blocked",
  "not-found": "Not found",
  "client-error": "Client error",
  "server-error": "Server error",
  unreachable: "Unreachable",
};

export const STATUS_HINTS: Record<SourceStatus, string> = {
  ok: "Answered 2xx directly.",
  redirect: "Answered 2xx after following redirects.",
  "bot-blocked":
    "403 or 429 from a WAF or bot-protection layer. This is not evidence of a broken link: the automated client was refused and a person must open the page to confirm it.",
  "not-found": "404 or 410. The record needs manual re-verification against the agency's current page.",
  "client-error": "Another 4xx (for example 401 or 405). Needs manual confirmation.",
  "server-error": "5xx at the time of the check. Needs manual confirmation.",
  unreachable:
    "Timeout, DNS failure, TLS error or refused connection from the network the check ran on. May reflect that network rather than the site.",
};

export const STATUS_TONES: Record<SourceStatus, string> = {
  ok: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  redirect: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  "bot-blocked": "border-amber-500/30 bg-amber-500/10 text-amber-300",
  "not-found": "border-rose-500/30 bg-rose-500/10 text-rose-300",
  "client-error": "border-rose-500/30 bg-rose-500/10 text-rose-300",
  "server-error": "border-rose-500/30 bg-rose-500/10 text-rose-300",
  unreachable: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
};
