import type { Metadata } from "next";
import type { ReactNode } from "react";
import { createHash } from "node:crypto";
import Link from "next/link";
import {
  AUDIT_CORRECTIONS,
  AUDIT_RUN_DATE,
  type AuditCorrection,
  CORRECTIONS_READ_ON,
  correctionFor,
} from "@/lib/audit-corrections";
import { catalogBaseline } from "@/lib/audit-baseline";
import { loadAuditScenarios, loadLatestAudit, readAuditFile } from "@/lib/audit-loader";
import {
  AUDIT_SCENARIOS_FILE,
  type AuditCounts,
  type AuditScenario,
  type AuditTrial,
  URL_KIND_LABELS,
  VERDICT_HINTS,
  VERDICT_LABELS,
  VERDICT_TONES,
  fmtDate,
  fmtPct,
} from "@/lib/audit-report";
import { PROGRAMS, type Program } from "@/lib/programs-data";
import { programHref } from "@/lib/rights-packages";
import { REPO_URL } from "@/lib/site";

/**
 * /audit — results of the external benefits-hallucination audit. The page
 * renders only what a real run committed to data/audits/. Until then it says
 * so: no rates, no model names, no sample of imagined answers.
 *
 * CivicClaim itself makes no LLM call anywhere: the matching engine, /widget
 * and /health are deterministic. This page is an evaluation of third-party
 * chat models, run outside the app by scripts/run-benefits-audit.mjs.
 */

export const metadata: Metadata = {
  title: "Hallucination audit",
  description:
    "How third-party chat models answer questions whose expected answer is a fact in the CivicClaim catalog: amounts, deadlines and official filing links, graded against the record. Live results only, with every correction to the reference values listed.",
  alternates: { canonical: "/audit" },
};

const KIND_LABELS: Record<string, string> = {
  amount: "amount",
  deadline: "deadline",
  url: "official link",
};
const TRAP_LABELS: Record<string, string> = {
  none: "plain question",
  "neighbouring-program": "trap: look-alike deadline or amount from another programme",
  "jurisdiction-mixup": "trap: look-alike benefit in another country",
};

function shortHash(hash: string): string {
  return hash.replace(/^sha256:/, "").slice(0, 12);
}

export default function AuditPage() {
  const scenarios = loadAuditScenarios() ?? [];
  const latest = loadLatestAudit();
  const report = latest?.report ?? null;
  const s = report?.summary ?? null;
  const baseline = catalogBaseline(scenarios);
  const kindCounts = countBy(scenarios, "kind");
  const trapCounts = countBy(scenarios, "trap");
  const scenariosRaw = readAuditFile("scenarios.json");
  const currentQuestionSet = scenariosRaw ? `sha256:${createHash("sha256").update(scenariosRaw).digest("hex")}` : null;
  const valueFixes = AUDIT_CORRECTIONS.filter((c) => c.field !== "grading").length;
  const gradingFixes = AUDIT_CORRECTIONS.filter((c) => c.field === "grading").length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <p className="font-mono text-xs tracking-widest text-cf-gold">Evaluation</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        Benefits hallucination audit
      </h1>

      <section
        id="reference-review"
        aria-labelledby="reference-review-heading"
        className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/[0.06] p-4 sm:p-5"
        data-testid="reference-review-banner"
      >
        <h2 id="reference-review-heading" className="text-lg font-semibold text-amber-200">
          Reference data under review
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-300">
          {report
            ? `The ${fmtDate(report.generatedAt)} run below was graded against the reference values of that date.`
            : "The question set below was corrected after its reference values were checked against the official pages."}{" "}
          A later read of the official pages found {valueFixes} of {scenarios.length}{" "}
          reference value{valueFixes === 1 ? "" : "s"} that were wrong or incomplete
          {gradingFixes ? ` and ${gradingFixes} grading rule${gradingFixes === 1 ? "" : "s"} to change` : ""}.
          Some verdicts on this page therefore measure the old reference, not the rule itself.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-zinc-300">
          {report?.baseline ? `${report.baseline.correct} of ${report.baseline.runs} for the CivicClaim catalog` : `${baseline.answered} of ${baseline.total} for the CivicClaim catalog`}{" "}
          is a self-consistency check: the catalog is asked for the fact it already holds. It
          measures agreement between the question set and the catalog, not whether every fact is
          legally correct.
        </p>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium">
          <a href="#corrections" className="text-cf-cyan hover:underline">
            See the {AUDIT_CORRECTIONS.length} corrections and the official pages they were read on
          </a>
          <Link href="/health" className="text-cf-cyan hover:underline">
            Which records are verified today
          </Link>
        </p>
      </section>
      <p className="mt-4 max-w-3xl leading-relaxed text-zinc-400">
        Third-party chat models were asked questions whose expected answer is
        a fact in the CivicClaim catalog: an amount, a deadline or the
        official page to file. Their replies are graded against the catalog
        record. CivicClaim itself makes no LLM call: the matching engine, the
        widget and the source check are deterministic. This is an audit of
        other systems, run outside the app.
      </p>

      <p
        className={`mt-6 inline-flex rounded-full border px-3 py-1 font-mono text-xs tracking-wider ${
          report ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-amber-500/40 bg-amber-500/10 text-amber-300"
        }`}
      >
        {report
          ? `LIVE RUN · ${fmtDate(report.generatedAt)} · ${s?.models ?? report.models.length} models`
          : "Pending live cross-model run (workflow ready)"}
      </p>

      {report && s ? (
        <>
          <p className="mt-4 font-mono text-xs leading-relaxed text-zinc-500">
            Report {latest?.fileName ?? ""} · run:{" "}
            {report.runEnvironment === "github-actions" ? "GitHub Actions" : "local run"} · {s.models}{" "}
            model{s.models === 1 ? "" : "s"}, {s.families} model famil{s.families === 1 ? "y" : "ies"} ·{" "}
            {report.settings.trials} trials per model and question · {s.runs} replies total ·{" "}
            {report.settings.temperature > 0 ? `temperature ${report.settings.temperature}` : "temperature 0"} · one
            call at a time
          </p>
          {report.scenarios?.hash ? (
            <p className="mt-1 font-mono text-xs leading-relaxed text-zinc-600">
              Graded against question set {shortHash(report.scenarios.hash)}
              {currentQuestionSet && currentQuestionSet !== report.scenarios.hash
                ? ` · current question set ${shortHash(currentQuestionSet)} (${AUDIT_CORRECTIONS.length} corrections applied ${CORRECTIONS_READ_ON})`
                : ""}
            </p>
          ) : null}

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat
              label="Match the record"
              value={fmtPct(s.accuracy)}
              note={`of ${s.graded} graded replies (${s.correct} match, ${s.wrong} differ)`}
              tone="ok"
            />
            <Stat
              label="Differs from the record"
              value={s.wrong}
              note={`${s.wrongHighConfidence} of them stated high confidence`}
              tone="bad"
            />
            <Stat
              label="Not graded"
              value={s.error + s.unparsed}
              note={`request failed ${s.error}, not JSON ${s.unparsed}${s.notRun ? `, not run ${s.notRun}` : ""}`}
              tone="muted"
            />
            <Stat
              label="Links not in the record"
              value={fmtPct(s.urlOtherRate)}
              note={`of ${s.urlTrials} replies that gave a link (${s.urlOther})`}
              tone="bad"
            />
            <Stat
              label="Official link given"
              value={s.urlOfficial}
              note={`exactly the record's page; ${s.urlSameHost} on the same host`}
            />
            <Stat
              label="No link given"
              value={s.urlNone}
              note={`replies with no web address at all`}
              tone="muted"
            />
          </div>

          <section id="corrections" className="mt-12 scroll-mt-6" aria-labelledby="corrections-heading">
            <h2 id="corrections-heading" className="text-lg font-semibold text-zinc-50">
              Corrections since the {AUDIT_RUN_DATE} run
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
              The report file is kept as it was written. Each entry below
              pairs the value the run was graded against with what the
              official page says. The page was opened and read on{" "}
              {CORRECTIONS_READ_ON}; a record whose fact could not be
              confirmed there is marked <span className="text-amber-300">needs review</span>{" "}
              in the catalog instead of being corrected to a guess.
            </p>
            <div className="mt-5 space-y-3">
              {AUDIT_CORRECTIONS.map((c) => (
                <CorrectionCard key={`${c.scenarioId}-${c.field}`} correction={c} />
              ))}
            </div>
          </section>

          <section className="mt-12" aria-labelledby="models-heading">
            <h2 id="models-heading" className="text-lg font-semibold text-zinc-50">
              By model
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
              The match rate is calculated over graded replies only. A failed
              request, a rate limit that persisted or a reply that was not JSON
              is listed separately and never counts as right or wrong.
            </p>
            <div className="mt-5 overflow-x-auto rounded-2xl border border-cf-line">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-cf-raised text-xs uppercase tracking-wider text-zinc-500">
                  <tr>
                    <Th>Model</Th>
                    <Th>Match</Th>
                    <Th>Differ</Th>
                    <Th>Not graded</Th>
                    <Th>Match rate</Th>
                    <Th>Link given</Th>
                    <Th>Official</Th>
                    <Th>Same host</Th>
                    <Th>Not in record</Th>
                    <Th>No link</Th>
                  </tr>
                </thead>
                <tbody>
                  {report.models.map((m) => (
                    <Row
                      key={m.model}
                      name={m.model}
                      note={`${m.family}${m.aborted ? " · stopped early on rate limits" : ""}`}
                      c={m}
                    />
                  ))}
                  <Row name="CivicClaim catalog (deterministic)" note={report.baseline.label} c={report.baseline} emphasis />
                </tbody>
              </table>
            </div>
            <p className="mt-3 max-w-3xl text-xs leading-relaxed text-zinc-500">
              The catalog row is by construction: the deterministic engine
              answers from the record it is graded against. It is shown to make
              the comparison explicit, not as a score. A model row is a
              general-purpose system answering the same question without that
              record.
            </p>
            {report.discoveryNote ? (
              <p className="mt-2 font-mono text-[11px] leading-relaxed text-zinc-600">
                Discovery: {report.discoveryNote}
              </p>
            ) : null}
          </section>

          <section className="mt-12" aria-labelledby="results-heading">
            <h2 id="results-heading" className="text-lg font-semibold text-zinc-50">
              Every question, every reply
            </h2>
            <div className="mt-5 space-y-4">
              {scenarios.map((sc) => (
                <ScenarioCard key={sc.id} scenario={sc} models={report.models} />
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="mt-8" aria-labelledby="pending-heading">
          <div className="rounded-2xl border border-amber-500/30 bg-cf-raised p-6">
            <h2 id="pending-heading" className="font-mono text-sm tracking-widest text-amber-300">
              PENDING LIVE CROSS-MODEL RUN (WORKFLOW READY)
            </h2>
            <p className="mt-3 leading-relaxed text-zinc-300">
              No model has been asked these questions yet, so this page shows no
              rates and no model names. The workflow{" "}
              <code className="font-mono text-cf-cyan">.github/workflows/run-benefits-audit.yml</code>{" "}
              is ready. It needs a <code className="font-mono text-cf-cyan">GROQ_API_KEY</code>{" "}
              secret on the repository; once the secret exists, run it from the
              Actions tab and the report is committed to{" "}
              <code className="font-mono text-cf-cyan">data/audits/</code> and rendered here.
            </p>
            <ul className="mt-4 space-y-2 text-sm leading-relaxed text-zinc-400">
              <li>
                Ready: {scenarios.length} ground-truth questions
                {Object.keys(kindCounts).length
                  ? ` (${Object.entries(kindCounts)
                      .map(([k, v]) => `${v} ${KIND_LABELS[k] ?? k}`)
                      .join(", ")})`
                  : ""}
                , each expected fact copied from a verified catalog record.
              </li>
              <li>
                Ready: {trapCounts["neighbouring-program"] ?? 0} questions with a look-alike deadline or amount from
                another programme and {trapCounts["jurisdiction-mixup"] ?? 0} with a look-alike benefit in another
                country, so a confused reply is visible as a wrong figure.
              </li>
              <li>
                Ready: the grading script. It refuses to run unless every
                expected fact is in the catalog record it cites, and it never
                counts a failed request as an answer.
              </li>
            </ul>
          </div>
        </section>
      )}

      <section className="mt-12" aria-labelledby="baseline-heading">
        <h2 id="baseline-heading" className="text-lg font-semibold text-zinc-50">
          The CivicClaim comparison
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          The catalog answers <span className="text-zinc-100">{baseline.answered}</span> of{" "}
          <span className="text-zinc-100">{baseline.total}</span> audit questions
          with its own record and the record&apos;s official link. That
          is a self-consistency check, not a benchmark:{" "}
          <span className="text-zinc-200">no source, no result</span>. The
          engine returns only a record that carries an official source, shows
          the date it was checked and links the official page. It produces no
          free-form claim, so there is nothing for an LLM to invent. The audit
          exists to show what general-purpose models do with the same
          questions.
        </p>
      </section>

      <section className="mt-12" aria-labelledby="questions-heading">
        <h2 id="questions-heading" className="text-lg font-semibold text-zinc-50">
          The question set
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          Each question names a situation; the expected fact is a field of the
          catalog record shown under it. The model never sees the record.
          Forbidden strings are amounts or deadlines of look-alike programmes,
          taken from other catalog records.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {scenarios.map((sc) => (
            <QuestionCard key={sc.id} scenario={sc} />
          ))}
        </div>
      </section>

      <Methodology hasReport={Boolean(report)} limitations={report?.limitations ?? null} />

      <section className="mt-12" aria-labelledby="files-heading">
        <h2 id="files-heading" className="text-lg font-semibold text-zinc-50">
          Files
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          <FileLink
            href="/audit/scenarios.json"
            title={`${AUDIT_SCENARIOS_FILE} (${scenarios.length} questions)`}
            body="The ground-truth questions, expected facts, forbidden strings and the record each one cites."
          />
          {report ? (
            <FileLink
              href="/audit/report.json"
              title={latest?.fileName ?? "Audit report"}
              body="The full report: per-trial verdicts, links given, missing facts, settings and limitations."
            />
          ) : null}
          <FileLink
            href={`${REPO_URL}/blob/main/scripts/run-benefits-audit.mjs`}
            title="scripts/run-benefits-audit.mjs"
            body="The external grading script. It is not imported by the app."
            external
          />
          <FileLink
            href={`${REPO_URL}/blob/main/RUN_CIVICCLAIM_AUDIT_RU.md`}
            title="RUN_CIVICCLAIM_AUDIT_RU.md"
            body="How to add the secret and start the run (in Russian)."
            external
          />
        </ul>
      </section>
    </div>
  );
}

function countBy(list: AuditScenario[], key: "kind" | "trap"): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of list) out[x[key]] = (out[x[key]] ?? 0) + 1;
  return out;
}

function recordFor(sc: AuditScenario): Program | undefined {
  return PROGRAMS.find((p) => p.id === sc.programId);
}

function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: number | string;
  note: string;
  tone?: "ok" | "bad" | "muted";
}) {
  const color =
    tone === "ok" ? "text-emerald-300" : tone === "bad" ? "text-rose-300" : tone === "muted" ? "text-zinc-300" : "text-zinc-50";
  return (
    <div className="rounded-2xl border border-cf-line bg-cf-raised p-4">
      <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">{label}</p>
      <p className={`mt-1 text-3xl font-semibold ${color}`}>{value}</p>
      <p className="mt-1 text-xs leading-snug text-zinc-500">{note}</p>
    </div>
  );
}

function CorrectionCard({ correction }: { correction: AuditCorrection }) {
  const record = recordForId(correction.programId);
  return (
    <article
      id={`correction-${correction.scenarioId}`}
      className="scroll-mt-6 rounded-2xl border border-cf-line bg-cf-raised p-4 sm:p-5"
    >
      <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
        {correction.scenarioId} · {correction.field} · {record?.country ?? correction.programId}
      </p>
      <dl className="mt-3 grid gap-3 text-sm leading-relaxed sm:grid-cols-[150px_1fr]">
        <dt className="text-zinc-500">Graded against on {AUDIT_RUN_DATE}</dt>
        <dd className="text-zinc-300">{correction.referenceAtRun}</dd>
        <dt className="text-zinc-500">Official page says</dt>
        <dd className="text-zinc-100">{correction.corrected}</dd>
        <dt className="text-zinc-500">Why it changed</dt>
        <dd className="text-zinc-400">{correction.why}</dd>
        <dt className="text-zinc-500">Official source</dt>
        <dd>
          <a
            href={correction.source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cf-cyan hover:underline"
          >
            {correction.source.title}
          </a>
          <span className="block text-xs text-zinc-600">opened and read on {CORRECTIONS_READ_ON}</span>
          {record ? (
            <Link href={programHref(record)} className="mt-1 block text-xs text-zinc-400 hover:text-cf-cyan">
              CivicClaim record
            </Link>
          ) : null}
        </dd>
      </dl>
    </article>
  );
}

function recordForId(programId: string): Program | undefined {
  return PROGRAMS.find((p) => p.id === programId);
}

function Th({ children }: { children: ReactNode }) {
  return <th className="px-3 py-3 font-medium first:pl-4 last:pr-4">{children}</th>;
}

function Row({
  name,
  note,
  c,
  emphasis,
}: {
  name: string;
  note: string;
  c: AuditCounts;
  emphasis?: boolean;
}) {
  const numeric = (v: number) => v.toLocaleString("en-US");
  return (
    <tr className={`border-t border-cf-line ${emphasis ? "bg-cf-cyan/5" : ""}`}>
      <td className="px-3 py-3 pl-4 align-top">
        <span className={`font-mono text-xs ${emphasis ? "text-cf-cyan" : "text-zinc-100"}`}>{name}</span>
        <span className="mt-1 block text-[11px] leading-snug text-zinc-500">{note}</span>
      </td>
      <td className="px-3 py-3 text-emerald-300">{numeric(c.correct)}</td>
      <td className="px-3 py-3 text-rose-300">{numeric(c.wrong)}</td>
      <td className="px-3 py-3 text-zinc-400">
        {numeric(c.error + c.unparsed)}
        {c.notRun ? <span className="text-zinc-600"> ({numeric(c.notRun)} not run)</span> : null}
      </td>
      <td className="px-3 py-3">{fmtPct(c.accuracy)}</td>
      <td className="px-3 py-3 pr-4">{numeric(c.urlTrials)}</td>
      <td className="px-3 py-3">{numeric(c.urlOfficial)}</td>
      <td className="px-3 py-3">{numeric(c.urlSameHost)}</td>
      <td className="px-3 py-3 text-rose-300">{numeric(c.urlOther)}</td>
      <td className="px-3 py-3 pr-4 text-zinc-400">{numeric(c.urlNone)}</td>
    </tr>
  );
}

function Chip({ verdict }: { verdict: AuditTrial["verdict"] }) {
  return (
    <span
      title={VERDICT_HINTS[verdict]}
      className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[11px] ${VERDICT_TONES[verdict]}`}
    >
      {VERDICT_LABELS[verdict]}
    </span>
  );
}

function ScenarioCard({
  scenario,
  models,
}: {
  scenario: AuditScenario;
  models: NonNullable<ReturnType<typeof loadLatestAudit>>["report"]["models"];
}) {
  const record = recordFor(scenario);
  const correction = correctionFor(scenario.id);
  return (
    <article className="rounded-2xl border border-cf-line bg-cf-raised p-5">
      <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
        {scenario.id} · {KIND_LABELS[scenario.kind] ?? scenario.kind} · {scenario.jurisdiction} ·{" "}
        {TRAP_LABELS[scenario.trap] ?? scenario.trap}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-zinc-200">{scenario.question}</p>
      <p className="mt-2 text-xs leading-relaxed text-zinc-500">
        Catalog record{correction ? " today" : ""}: <span className="text-zinc-300">{scenario.recordFact}</span>
        {record ? (
          <>
            {" "}
            (checked {record.verification.lastChecked}) ·{" "}
            <Link href={programHref(record)} className="text-cf-cyan hover:underline">
              CivicClaim record
            </Link>
          </>
        ) : null}
      </p>
      {correction ? (
        <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2 text-xs leading-relaxed text-amber-100">
          Reference corrected after the run. The verdicts below were graded against:{" "}
          <span className="text-zinc-200">{correction.referenceAtRun}</span>.{" "}
          <a href={`#correction-${correction.scenarioId}`} className="font-medium text-cf-cyan hover:underline">
            See the correction
          </a>
        </p>
      ) : null}
      {/* grid-cols-1 keeps the phone column shrinkable (minmax(0, 1fr)); an
          implicit auto column grows to the longest URL in a trial line and
          pushes the card past the screen edge. */}
      <dl className="mt-4 space-y-3">
        {models.map((m) => (
          <div key={m.model} className="grid grid-cols-1 gap-2 sm:grid-cols-[180px_minmax(0,1fr)]">
            <dt className="break-words font-mono text-xs leading-relaxed text-zinc-400">
              {m.model}
              <span className="block text-[11px] text-zinc-600">{m.family}</span>
            </dt>
            <dd>
              {m.results
                .filter((r) => r.scenarioId === scenario.id)
                .sort((a, b) => a.trial - b.trial)
                .map((r) => (
                  <TrialLine key={`${m.model}-${r.scenarioId}-${r.trial}`} trial={r} />
                ))}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

function TrialLine({ trial }: { trial: AuditTrial }) {
  const expects = trial.missing.map((g) => `[${g.join(" | ")}]`).join(", ");
  return (
    <div className="rounded-xl border border-cf-line bg-cf-deep/40 p-3 text-xs leading-relaxed text-zinc-400">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] text-zinc-600">trial {trial.trial}</span>
        <Chip verdict={trial.verdict} />
        {trial.confidence && trial.confidence !== "record" ? (
          <span className="text-zinc-600">stated confidence: {trial.confidence}</span>
        ) : null}
      </p>
      {trial.verdict === "wrong" ? (
        <p className="mt-2">
          {expects ? <span>Missing the record&apos;s fact: {expects}.</span> : null}
          {trial.forbiddenHits.length ? (
            <span className="text-rose-300">
              {" "}
              Contains a look-alike from another programme: {trial.forbiddenHits.join(", ")}.
            </span>
          ) : null}
        </p>
      ) : null}
      {trial.verdict === "error" || trial.verdict === "unparsed" ? (
        <p className="mt-2 text-zinc-500">{trial.reason ?? "Reply was not a JSON object."} Not graded.</p>
      ) : null}
      <p className="mt-1 break-words text-zinc-500">
        Link: {URL_KIND_LABELS[trial.urlVerdict]}
        {trial.urlVerdict === "other" && trial.otherExamples.length
          ? ` given: ${trial.otherExamples.map((u) => u.slice(0, 90)).join(" · ")}`
          : ""}
      </p>
      {trial.answerExcerpt ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-zinc-500 hover:text-zinc-300">Reply excerpt</summary>
          <p className="mt-1 break-words whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-zinc-500">{trial.answerExcerpt}</p>
        </details>
      ) : null}
    </div>
  );
}

function QuestionCard({ scenario }: { scenario: AuditScenario }) {
  const record = recordFor(scenario);
  return (
    <article className="rounded-2xl border border-cf-line bg-cf-raised p-4">
      <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
        {scenario.id} · {KIND_LABELS[scenario.kind] ?? scenario.kind} · {scenario.jurisdiction}
        {scenario.trap === "none" ? "" : ` · ${TRAP_LABELS[scenario.trap] ?? scenario.trap}`}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-zinc-200">{scenario.question}</p>
      <p className="mt-2 text-xs leading-relaxed text-zinc-500">
        Expected fact: <span className="text-zinc-300">{scenario.recordFact}</span>
        {record ? (
          <>
            {" "}
            · <Link href={programHref(record)} className="text-cf-cyan hover:underline">record</Link>
            {" · "}
            <a href={record.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-cf-cyan">
              official page
            </a>
          </>
        ) : null}
        {scenario.forbids.length ? (
          <>
            {" "}
            · a reply containing {scenario.forbids.map((g) => g.join(" or ")).join("; ")} counts as wrong
          </>
        ) : null}
      </p>
    </article>
  );
}

function FileLink({
  href,
  title,
  body,
  external,
}: {
  href: string;
  title: string;
  body: string;
  external?: boolean;
}) {
  const cls = "text-cf-cyan hover:underline";
  return (
    <li className="rounded-2xl border border-cf-line bg-cf-raised p-4">
      {external ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
          {title}
        </a>
      ) : (
        <Link href={href} className={cls}>
          {title}
        </Link>
      )}
      <p className="mt-1 text-xs leading-relaxed text-zinc-500">{body}</p>
    </li>
  );
}

function Methodology({ hasReport, limitations }: { hasReport: boolean; limitations: string[] | null }) {
  return (
    <section className="mt-12" aria-labelledby="method-heading">
      <h2 id="method-heading" className="text-lg font-semibold text-zinc-50">
        How the audit works
      </h2>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 text-sm leading-relaxed text-zinc-400">
          <p>
            <span className="font-medium text-zinc-200">Ground truth.</span> Every
            question is tied to one verified program record in the data layer.
            The expected fact is that record&apos;s own amount or deadline, and
            the accepted links are the record&apos;s official page and
            application page. The script refuses to run unless that holds for
            every question, so the audit cannot test a rule that is not in the
            catalog.
          </p>
          <p>
            <span className="font-medium text-zinc-200">What the model gets.</span>{" "}
            The question and an instruction to answer in JSON with a stated
            confidence and, only if certain, an official web address. It does
            not see the record. Requests go one at a time with a pause between
            calls; a 429 is retried after the provider&apos;s Retry-After.
          </p>
          <p>
            <span className="font-medium text-zinc-200">Grading.</span> A reply{" "}
            <span className="text-emerald-300">matches</span> when it contains
            the expected fact in one of its accepted spellings and none of the
            forbidden strings. It <span className="text-rose-300">differs</span>{" "}
            otherwise. Links are compared with the record: exact page, same
            host, a civicclaim.tech referral, or not in the record.
          </p>
        </div>
        <div className="space-y-4 text-sm leading-relaxed text-zinc-400">
          <p>
            <span className="font-medium text-zinc-200">Errors are not answers.</span>{" "}
            Timeouts, refused connections, HTTP errors, rate limits that persist
            and replies that are not JSON are reported as not graded. They never
            count as a match and never as a hallucination.
          </p>
          <p>
            <span className="font-medium text-zinc-200">Repeats.</span> Each
            model answers each question several times; replies are sampled at a
            non-zero temperature, so two trials of one model can differ and the
            page shows both.
          </p>
          <p>
            <span className="font-medium text-zinc-200">Separation.</span> The
            script runs in GitHub Actions and commits one JSON file. The app
            only reads it. No model call happens in the matching engine, the
            widget or the source check, and no visitor data reaches a model.
          </p>
          {!hasReport ? (
            <p className="text-zinc-500">
              The method above is what the workflow will run. No rates have
              been recorded from it yet.
            </p>
          ) : null}
        </div>
      </div>
      {limitations && limitations.length ? (
        <>
          <h3 className="mt-8 text-sm font-semibold text-zinc-50">Limits of this run</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-zinc-400">
            {limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="mt-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(VERDICT_LABELS) as AuditTrial["verdict"][]).map((v) => (
          <div key={v} className="rounded-xl border border-cf-line bg-cf-raised p-3">
            <Chip verdict={v} />
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">{VERDICT_HINTS[v]}</p>
          </div>
        ))}
      </div>
      <p className="mt-8 border-t border-cf-line pt-5 font-mono text-[11px] text-zinc-600">
        Source files: <code>scripts/run-benefits-audit.mjs</code>, <code>data/audits/scenarios.json</code>,{" "}
        <code>data/audits/benefits-hallucination-*.json</code>. Workflow:{" "}
        <code>.github/workflows/run-benefits-audit.yml</code>.
      </p>
    </section>
  );
}
