import type { Metadata } from "next";
import Link from "next/link";
import {
  SOURCE_STATUSES,
  STALE_AFTER_DAYS,
  STATUS_HINTS,
  STATUS_LABELS,
  STATUS_TONES,
  daysSince,
} from "@/lib/source-health";
import { loadSourceHealth } from "@/lib/source-health-loader";
import { SourceHealthTable, type HealthRow } from "@/components/civic/source-health-table";

/**
 * /health — status of every official link the catalog ships, read from the
 * latest automated snapshot (data/source-health.json). All counts come from
 * the snapshot; when no run has been recorded the page says so instead of
 * showing numbers.
 */

export const metadata: Metadata = {
  title: "Source health",
  description:
    "Automated status of every official link the CivicClaim catalog ships: which answered, which moved, which a WAF blocked and which need manual re-verification.",
  alternates: { canonical: "/health" },
};

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

export default function SourceHealthPage() {
  const snap = loadSourceHealth();
  const rows: HealthRow[] = (snap?.entries ?? []).map((e) => ({
    id: e.id,
    kind: e.kind,
    title: e.title,
    operator: e.operator,
    jurisdiction: e.jurisdiction,
    url: e.url,
    programPath: e.programPath,
    checkedAt: e.checkedAt,
    checkedDays: e.checkedAt && snap ? daysSince(e.checkedAt, snap.generatedAt) : null,
    status: e.status,
    reason: e.reason,
    httpStatus: e.httpStatus,
    finalUrl: e.finalUrl,
    redirectCount: e.redirects?.length ?? 0,
    hashChanged: e.hashChanged,
  }));

  const entries = snap?.entries ?? [];
  const s = snap?.summary;
  const kindCounts: Record<string, number> = {};
  for (const e of entries) kindCounts[e.kind] = (kindCounts[e.kind] ?? 0) + 1;
  const statusCounts: Record<string, number> = { all: entries.length };
  for (const st of SOURCE_STATUSES) {
    statusCounts[st] = entries.filter((e) => e.status === st).length;
  }
  const needsReview = entries.filter(
    (e) => e.status === "not-found" || e.status === "server-error" || e.status === "client-error",
  );
  const registryCount = kindCounts["registry-source"] ?? 0;
  const programCount = (kindCounts["program-source"] ?? 0) + (kindCounts["program-apply"] ?? 0);
  const catalogCount = kindCounts["catalog-source"] ?? 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <p className="font-mono text-xs tracking-widest text-cf-gold">Infrastructure</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        Source health
      </h1>
      <p className="mt-4 max-w-3xl leading-relaxed text-zinc-400">
        Every official link the catalog ships, requested by one automated client
        and reported as found. The rule the catalog is built on is{" "}
        <span className="text-zinc-200">no source, no result</span>: a record
        whose official page is gone is pulled until a person re-verifies it.
        This page shows where that stands.
      </p>

      {!snap ? (
        <PendingBlock rows={rows.length} />
      ) : (
        <>
          <p className="mt-6 font-mono text-xs leading-relaxed text-zinc-500">
            Snapshot {fmtDate(snap.generatedAt)} · run:{" "}
            {snap.runEnvironment === "github-actions" ? "GitHub Actions" : "local run"}{" "}
            · {s?.uniqueUrls ?? entries.length} unique URLs across {entries.length} entries:{" "}
            {registryCount} World Library registry, {programCount} program source and application,{" "}
            {catalogCount} open-data
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Entries checked" value={entries.length} note={`${s?.uniqueUrls ?? entries.length} unique URLs`} />
            <Stat label="Reachable" value={s?.reachable ?? 0} note={`ok ${s?.ok ?? 0} · moved ${s?.redirect ?? 0}`} tone="ok" />
            <Stat label="Bot-blocked" value={s?.botBlocked ?? 0} note="403 / 429 / challenge page — manual check" tone="warn" />
            <Stat label="Broken" value={s?.broken ?? 0} note="404 / 5xx — manual re-verification" tone="bad" />
            <Stat label="Changed content" value={s?.changedHashes ?? 0} note="page text differs from previous snapshot" />
            <Stat
              label={`Stale > ${STALE_AFTER_DAYS}d`}
              value={s?.stale ?? 0}
              note={`of ${s?.withCheckDate ?? 0} records with a check date`}
              tone="warn"
            />
            <Stat label="Unreachable" value={s?.unreachable ?? 0} note="timeout, DNS, TLS, refused or no page content" tone="muted" />
            <Stat
              label="No check date"
              value={entries.length - (s?.withCheckDate ?? 0)}
              note="registry and open-data entries carry none"
              tone="muted"
            />
          </div>

          <section className="mt-12" aria-labelledby="review-heading">
            <h2 id="review-heading" className="text-lg font-semibold text-zinc-50">
              Needs manual review ({needsReview.length})
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
              These official links answered 404, 410, another 4xx or 5xx at the
              time of the check. One automated request is not a verdict: each
              record is checked by hand against the agency&apos;s current page
              before it is edited or withdrawn.
            </p>
            {needsReview.length === 0 ? (
              <p className="mt-4 rounded-xl border border-cf-line bg-cf-raised p-4 text-sm text-zinc-400">
                No 404 or 5xx response in this snapshot.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {needsReview.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-col gap-1 rounded-xl border border-cf-line bg-cf-raised p-4 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                  >
                    <span>
                      <span className="font-medium text-zinc-100">{e.title}</span>
                      <span className="text-zinc-500"> · {e.jurisdiction}</span>
                      <span className="ml-2 font-mono text-[11px] text-rose-300">
                        {STATUS_LABELS[e.status]} {e.httpStatus ?? ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-xs">
                      <a href={e.url} target="_blank" rel="noopener noreferrer" className="font-mono text-cf-cyan hover:underline">
                        official page
                      </a>
                      {e.programPath ? (
                        <Link href={e.programPath} className="text-zinc-400 hover:text-cf-cyan">
                          CivicClaim record
                        </Link>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-12" aria-labelledby="table-heading">
            <h2 id="table-heading" className="text-lg font-semibold text-zinc-50">
              All entries
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
              Filter by status or kind, or search by title, agency,
              jurisdiction or URL. Filtering runs in this browser tab only.
            </p>
            <div className="mt-5">
              <SourceHealthTable rows={rows} counts={statusCounts} />
            </div>
          </section>
        </>
      )}

      <Methodology hasSnapshot={Boolean(snap)} settings={snap?.settings} />
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: number;
  note: string;
  tone?: "ok" | "warn" | "bad" | "muted";
}) {
  const color =
    tone === "ok"
      ? "text-emerald-300"
      : tone === "warn"
        ? "text-amber-300"
        : tone === "bad"
          ? "text-rose-300"
          : tone === "muted"
            ? "text-zinc-300"
            : "text-zinc-50";
  return (
    <div className="rounded-2xl border border-cf-line bg-cf-raised p-4">
      <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">{label}</p>
      <p className={`mt-1 text-3xl font-semibold ${color}`}>{value}</p>
      <p className="mt-1 text-xs leading-snug text-zinc-500">{note}</p>
    </div>
  );
}

function PendingBlock({ rows }: { rows: number }) {
  return (
    <div className="mt-8 rounded-2xl border border-cf-line bg-cf-raised p-6">
      <p className="font-mono text-xs tracking-widest text-amber-300">
        PENDING FIRST AUTOMATED RUN
      </p>
      <p className="mt-3 leading-relaxed text-zinc-300">
        No source-health snapshot has been committed yet, so this page shows no
        statuses. The workflow{" "}
        <code className="font-mono text-cf-cyan">.github/workflows/check-sources.yml</code>{" "}
        checks every link in the data layer ({rows || 0} collected) weekly and
        commits <code className="font-mono text-cf-cyan">data/source-health.json</code>{" "}
        when a status changes.
      </p>
    </div>
  );
}

function Methodology({
  hasSnapshot,
  settings,
}: {
  hasSnapshot: boolean;
  settings?: { concurrency: number; timeoutMs: number; staleAfterDays: number } | null;
}) {
  const timeout = settings ? Math.round(settings.timeoutMs / 1000) : 12;
  const concurrency = settings?.concurrency ?? 4;
  return (
    <section className="mt-12" aria-labelledby="method-heading">
      <h2 id="method-heading" className="text-lg font-semibold text-zinc-50">
        How the check works
      </h2>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 text-sm leading-relaxed text-zinc-400">
          <p>
            The link list is not typed by hand. <code className="font-mono text-zinc-300">scripts/check-sources.mjs</code>{" "}
            imports the data layer and collects every <code className="font-mono text-zinc-300">https</code> URL
            the verified programs, the World Library registry and the open-data
            catalog ship. If a record is added to the data layer, its link is
            checked on the next run.
          </p>
          <p>
            Each URL gets one GET request with a {timeout}-second timeout, at most{" "}
            {concurrency} requests in flight and at least 150 ms between
            request starts. Redirects are followed for up to six hops and the
            final URL is recorded. The checker sends a browser-compatible
            User-Agent string that names itself and this page. No LLM is involved.
          </p>
          <p>
            A 403 or 429 means a WAF or bot-protection layer refused the
            automated client. It is reported as <span className="text-amber-300">bot-blocked</span>,
            not as a broken link and not as OK: the page may be perfectly
            healthy for a person. Open it manually to confirm.
          </p>
            <p>
              A page that answered 200 but served a known bot-protection page is
              reported the same way: a challenge or verification notice in its
              text, or the vendor&apos;s challenge markup in an otherwise empty
              page shell.
            </p>
            <p>
              A 200 that carried no readable page at all is reported as{" "}
              <span className="text-zinc-300">unreachable</span>, not as OK: nothing
              was fetched that could be checked.
            </p>
          {hasSnapshot ? null : (
            <p className="text-zinc-500">
              The method above is what the workflow will run; no statuses have
              been recorded from it yet.
            </p>
          )}
        </div>
        <div className="space-y-4 text-sm leading-relaxed text-zinc-400">
          <p>
            <span className="font-medium text-zinc-200">Content hash.</span> For
            pages that answered 2xx the checker reads up to 256 KB of the body,
            strips scripts, styles and comments, collapses whitespace, and
            stores a SHA-256 of the normalized text. A difference from the
            previous snapshot is listed as <span className="text-amber-300">changed content</span>:
            a prompt to re-read the page, not proof that a rule changed.
            Pages with rotating text will differ on every run.
          </p>
          <p>
            <span className="font-medium text-zinc-200">Record age.</span> Program
            records carry the date they were last verified by a person. A record
            verified more than {STALE_AFTER_DAYS} days before the snapshot is
            flagged as stale. World Library and open-data entries have no
            per-entry verification date and show &quot;no recorded check date&quot;.
          </p>
          <p>
            <span className="font-medium text-zinc-200">Limits.</span> Statuses
            come from one request on one network at one moment. Timeouts, DNS
            and TLS failures (<span className="text-zinc-300">unreachable</span>) can
            reflect that network rather than the site, so the snapshot records
            where the run happened. Nothing on this page is a substitute for a
            person opening the link before a record is edited.
          </p>
          <p className="text-zinc-500">
            Reports of a wrong link are welcome at{" "}
            <Link href="/contribute#report" className="text-cf-cyan hover:underline">
              /contribute
            </Link>
            .
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {SOURCE_STATUSES.map((st) => (
          <div key={st} className="rounded-xl border border-cf-line bg-cf-raised p-3">
            <span
              className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[11px] ${STATUS_TONES[st]}`}
            >
              {STATUS_LABELS[st]}
            </span>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">{STATUS_HINTS[st]}</p>
          </div>
        ))}
      </div>

      <p className="mt-8 border-t border-cf-line pt-5 font-mono text-[11px] text-zinc-600">
        Source files: <code>scripts/check-sources.mjs</code>, <code>scripts/lib/source-entries.mjs</code>,{" "}
        <code>scripts/lib/source-status.mjs</code>, <code>data/source-health.json</code>.
        Weekly run: <code>.github/workflows/check-sources.yml</code>.
      </p>
    </section>
  );
}
