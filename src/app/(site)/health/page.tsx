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
import { PROGRAMS } from "@/lib/programs-data";
import { programHref } from "@/lib/rights-packages";
import { SourceHealthTable, type HealthRow } from "@/components/civic/source-health-table";

/**
 * /health — two separate checks, reported separately.
 *
 * 1. Link reachability: the status of every official link the catalog
 *    ships, read from the latest automated snapshot
 *    (data/source-health.json). All counts come from the snapshot; when no
 *    run has been recorded the page says so instead of showing numbers.
 * 2. Rule verification: whether a person read each record's amounts,
 *    deadlines and rules on the official page. Counted from the data
 *    layer on every render, never typed into this file.
 *
 * A link that answers proves nothing about the facts on it, so a green
 * reachability count is never presented as verification.
 */

export const metadata: Metadata = {
  title: "Source health",
  description:
    "Two separate checks: whether every official link the CivicClaim catalog ships answered the automated request, and which program records a person has verified against the official page.",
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

  // Rule verification, counted from the data layer on every render.
  const recordsNeedingReview = PROGRAMS.filter((p) => p.verification.status === "needs-review");
  const verifiedCount = PROGRAMS.length - recordsNeedingReview.length;
  const countryCount = new Set(PROGRAMS.map((p) => p.country)).size;
  const checkDates = PROGRAMS.map((p) => p.verification.lastChecked).sort();
  const latestCheckDate = checkDates[checkDates.length - 1];
  const oldestCheckDate = checkDates[0];
  const latestCheckCount = checkDates.filter((d) => d === latestCheckDate).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <p className="font-mono text-xs tracking-widest text-cf-gold">Infrastructure</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        Source health
      </h1>
      <p className="mt-4 max-w-3xl leading-relaxed text-zinc-400">
        Two different checks are reported here, and they are not the same
        thing. <span className="text-zinc-200">Link reachability</span> is an
        automated request to every official page the catalog links to.{" "}
        <span className="text-zinc-200">Rule verification</span> is a person
        reading the amounts, deadlines and eligibility rules on that page and
        recording the date. A page that answers can still carry a changed
        rate, so a reachable link never counts as a verified fact.
      </p>

      {!snap ? (
        <PendingBlock rows={rows.length} />
      ) : (
        <>
          <h2 className="mt-10 text-lg font-semibold text-zinc-50">Link reachability</h2>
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
              Links that need manual review ({needsReview.length})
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

      <RuleVerification
        total={PROGRAMS.length}
        verified={verifiedCount}
        countries={countryCount}
        needsReview={recordsNeedingReview}
        latestCheckDate={latestCheckDate}
        latestCheckCount={latestCheckCount}
        oldestCheckDate={oldestCheckDate}
      />

      <Methodology hasSnapshot={Boolean(snap)} settings={snap?.settings} />
    </div>
  );
}

function RuleVerification({
  total,
  verified,
  countries,
  needsReview,
  latestCheckDate,
  latestCheckCount,
  oldestCheckDate,
}: {
  total: number;
  verified: number;
  countries: number;
  needsReview: typeof PROGRAMS;
  latestCheckDate: string;
  latestCheckCount: number;
  oldestCheckDate: string;
}) {
  return (
    <section className="mt-12" aria-labelledby="rule-verification-heading" data-testid="rule-verification">
      <h2 id="rule-verification-heading" className="text-lg font-semibold text-zinc-50">
        Rule verification
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
        Every program record carries a status set when a person reads its
        official page:{" "}
        <span className="text-emerald-300">verified</span> when the amounts,
        deadlines and rules were confirmed there,{" "}
        <span className="text-amber-300">needs review</span> when a key fact
        could not be confirmed. A record marked needs review is left out of
        the public rule pack until its page confirms it again. When a later
        reading corrects a value that an earlier check accepted, the earlier
        value stays on record and the correction is listed with it.
      </p>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Program records" value={total} note={`${countries} countries`} />
        <Stat
          label="Verified"
          value={verified}
          note="amounts, deadlines and rules confirmed on the official page"
          tone="ok"
        />
        <Stat
          label="Needs review"
          value={needsReview.length}
          note={
            needsReview.length === 0
              ? "no record is withheld from the rule pack"
              : "withheld from the rule pack until re-confirmed"
          }
          tone={needsReview.length === 0 ? "muted" : "warn"}
        />
        <Stat
          label={`Last read ${latestCheckDate}`}
          value={latestCheckCount}
          note={`records confirmed on that date · oldest check ${oldestCheckDate}`}
        />
      </div>
      {needsReview.length === 0 ? (
        <p className="mt-4 rounded-xl border border-cf-line bg-cf-raised p-4 text-sm text-zinc-400">
          No record is marked needs review. Each record&apos;s own page shows
          its verification status and the date of the last check.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {needsReview.map((p) => (
            <li
              key={p.id}
              className="flex flex-col gap-1 rounded-xl border border-cf-line bg-cf-raised p-4 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4"
            >
              <span>
                <Link href={programHref(p)} className="font-medium text-zinc-100 hover:text-cf-cyan">
                  {p.name}
                </Link>
                <span className="text-zinc-500"> · {p.country}</span>
                {p.verification.reason ? (
                  <span className="mt-1 block text-zinc-400">{p.verification.reason}</span>
                ) : null}
              </span>
              <a
                href={p.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 font-mono text-xs text-cf-cyan hover:underline"
              >
                official page
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm leading-relaxed text-zinc-400">
        Corrections made after an earlier check are listed on{" "}
        <Link href="/audit#corrections" className="text-cf-cyan hover:underline">
          /audit
        </Link>
        , and how a record is verified is described on{" "}
        <Link href="/method" className="text-cf-cyan hover:underline">
          /method
        </Link>
        .
      </p>
    </section>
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
        link statuses. The workflow{" "}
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
