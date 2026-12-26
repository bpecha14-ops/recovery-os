"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { PROGRAMS } from "@/lib/programs-data";
import { PENSION_CREDIT, UNCLAIMED_BALANCES, cad, gbp } from "@/lib/reference-values";
import {
  BALANCE_EXAMPLES,
  FICTIONAL,
  changedIndexes,
  checkAdviceLines,
  comparePensionCredit,
  unclaimedConclusion,
  type BalanceChoice,
  type PeriodId,
  type RateRow,
} from "@/lib/check-advice";

/**
 * /check-advice — two independent cards, all state in this component.
 *
 * Card 1 compares one weekly income with each published Pension Credit
 * standard rate and shows what advice based on a single rate would have
 * concluded. Card 2 shows how long the Bank of Canada holds a balance for
 * three amount examples. Nothing is fetched, stored or sent: the figures
 * come from src/lib/reference-values.ts and the arithmetic from
 * src/lib/check-advice.ts, and both run in this browser tab. No field on
 * this page accepts an account number, a name or any other identifier.
 */

const MARK = "Fictional example / client-side only";
const HIGHLIGHT = "ring-2 ring-amber-400/70 bg-amber-400/[0.07]";

const UNCLAIMED_RECORDS = PROGRAMS.filter((p) => p.category === "unclaimed");

function ChangedTag() {
  return (
    <span className="ml-2 inline-flex items-center rounded-full border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-200">
      Changed
    </span>
  );
}

function OfficialLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-cf-cyan underline decoration-cf-cyan/40 underline-offset-2 hover:decoration-cf-cyan"
    >
      {children}
    </a>
  );
}

export function CheckAdvice() {
  // Card 1
  const [incomeText, setIncomeText] = useState(String(FICTIONAL.weeklyIncome));
  const [income, setIncome] = useState(FICTIONAL.weeklyIncome);
  const [quoted, setQuoted] = useState<PeriodId>(FICTIONAL.quotedPeriod);
  const [pcNote, setPcNote] = useState<string | null>(null);
  const [pcCrossed, setPcCrossed] = useState<PeriodId[]>([]);
  const [adviceChanged, setAdviceChanged] = useState(false);

  // Card 2
  const [countryId, setCountryId] = useState(UNCLAIMED_BALANCES.programId);
  const [choice, setChoice] = useState<BalanceChoice>("below");
  const [ucNote, setUcNote] = useState<string | null>(null);
  const [ucChanged, setUcChanged] = useState(false);

  const incomeValid = income > 0;
  const pc = comparePensionCredit(incomeValid ? income : 0, quoted);
  const uc = unclaimedConclusion(choice);
  const record = UNCLAIMED_RECORDS.find((p) => p.id === countryId) ?? UNCLAIMED_RECORDS[0];
  const isCanada = record.id === UNCLAIMED_BALANCES.programId;

  const applyIncome = (text: string) => {
    setIncomeText(text);
    const next = Number(text);
    if (!Number.isFinite(next) || next <= 0 || next > 5000) return;
    const before = comparePensionCredit(income, quoted);
    const after = comparePensionCredit(next, quoted);
    const crossed = after.rows.filter((r, i) => r.relation !== before.rows[i].relation).map((r) => r.id);
    const why = crossed.length
      ? `${crossed
          .map((id) => {
            const b = before.rows.find((r) => r.id === id)!;
            const a = after.rows.find((r) => r.id === id)!;
            return `the ${a.label} comparison moved from "${b.conclusion}" to "${a.conclusion}"`
          })
          .join("; ")}.`
      : `every gap moved by ${gbp(Math.abs(after.income - before.income))}; no comparison crossed a rate.`;
    setPcNote(`Weekly income changed from ${gbp(before.income)} to ${gbp(after.income)}: ${why}`);
    setPcCrossed(crossed);
    setAdviceChanged(before.advice.text !== after.advice.text);
    setIncome(next);
  };

  const applyQuoted = (next: PeriodId) => {
    const before = comparePensionCredit(incomeValid ? income : 0, quoted);
    const after = comparePensionCredit(incomeValid ? income : 0, next);
    const b = before.rows.find((r) => r.id === quoted)!;
    const a = after.rows.find((r) => r.id === next)!;
    setPcNote(
      `The rate the advice quotes changed from ${b.label} (${gbp(b.rate)}) to ${a.label} (${gbp(a.rate)}). The same income now reads: ${a.conclusion}.`,
    );
    setPcCrossed([]);
    setAdviceChanged(true);
    setQuoted(next);
  };

  const applyChoice = (next: BalanceChoice) => {
    const before = unclaimedConclusion(choice);
    const after = unclaimedConclusion(next);
    const from =
      before.amount === null ? "an unknown amount" : cad(before.amount);
    const to = after.amount === null ? "an unknown amount" : cad(after.amount);
    setUcNote(
      `Amount example changed from ${from} to ${to}: the holding period changed from ${before.years.join(" or ")} years to ${after.years.join(" or ")} years. ${after.lines[0]}`,
    );
    setUcChanged(true);
    setChoice(next);
  };

  const applyCountry = (nextId: string) => {
    const next = UNCLAIMED_RECORDS.find((p) => p.id === nextId);
    if (!next || next.id === record.id) return;
    setUcNote(
      `Country changed from ${record.country} to ${next.country}: this card now shows the ${next.country} record, ${next.name}. The Bank of Canada holding periods apply to Canada only.`,
    );
    setUcChanged(true);
    setCountryId(next.id);
  };

  const summary = checkAdviceLines(pc, uc, `${record.country}, ${record.name}`);

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <p className="font-mono text-xs tracking-widest text-cf-gold">Pilot</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        Check advice you received
      </h1>
      <p className="mt-4 max-w-3xl leading-relaxed text-zinc-400">
        Two independent cards compare a piece of advice with the published
        rates and rules. Change a figure and the card says at once which
        conclusion changed and why.
      </p>

      <div
        className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/[0.06] p-4 sm:p-5"
        data-testid="fictional-note"
      >
        <p className="inline-flex flex-wrap items-center gap-2 font-mono text-xs font-medium tracking-wide text-amber-200">
          {MARK}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-zinc-300">
          {FICTIONAL.name} is {FICTIONAL.age}, lives in England and once had a bank
          account in Canada. {FICTIONAL.name} is not a real person: the figures
          below are {FICTIONAL.name}&apos;s, set as defaults, not yours. This page
          sends nothing to a server, loads no analytics beacon and no AI
          assistant, and asks for no account number, name or identifier.
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {/* ------------------------------------------------------------ Card 1 */}
        <section
          aria-labelledby="card-pension-heading"
          data-testid="card-pension"
          className="rounded-2xl border border-cf-line bg-cf-raised p-5 sm:p-6"
        >
          <p className="font-mono text-xs tracking-widest text-cf-gold">Card 1</p>
          <h2 id="card-pension-heading" className="mt-2 text-xl font-semibold text-zinc-50">
            Check advice I received
          </h2>
          <p className="mt-1 text-sm text-zinc-400">England · Pension Credit</p>

          <div className="no-print mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pc-income" className="text-sm font-medium text-zinc-200">
                Weekly income (£)
              </label>
              <input
                id="pc-income"
                type="number"
                inputMode="decimal"
                min={0.01}
                max={5000}
                step={0.01}
                value={incomeText}
                onChange={(e) => applyIncome(e.target.value)}
                aria-invalid={!incomeValid}
                aria-describedby="pc-income-help"
                className="mt-1 w-full rounded-lg border border-cf-line bg-cf-deep px-3 py-2 text-zinc-100 focus:border-amber-400/60 focus:outline-none"
              />
              <p id="pc-income-help" className="mt-1 text-xs text-zinc-500">
                {FICTIONAL.name}&apos;s example: £{FICTIONAL.weeklyIncome} a week. A
                number between £0.01 and £5,000.
              </p>
            </div>
            <div>
              <label htmlFor="pc-quoted" className="text-sm font-medium text-zinc-200">
                Rate the advice quoted
              </label>
              <select
                id="pc-quoted"
                value={quoted}
                onChange={(e) => applyQuoted(e.target.value as PeriodId)}
                className="mt-1 w-full rounded-lg border border-cf-line bg-cf-deep px-3 py-2 text-zinc-100 focus:border-amber-400/60 focus:outline-none"
              >
                {PENSION_CREDIT.periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} · £{p.single.toFixed(2)} a week
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-zinc-500">
                The standard amount for a single person, as a leaflet or an
                adviser might quote it.
              </p>
            </div>
          </div>

          <p role="status" aria-live="polite" className="no-print mt-3 text-sm text-zinc-400">
            {pcNote ?? "Change the income or the quoted rate to see what moves."}
          </p>

          {!incomeValid ? (
            <p className="mt-4 rounded-xl border border-amber-400/40 p-3 text-sm text-amber-200">
              Enter a weekly income above £0 to compare it with the rates.
            </p>
          ) : (
            <>
              <ul className="mt-5 space-y-2" aria-label="Income compared with each published rate">
                {pc.rows.map((row) => (
                  <RateLine key={row.id} row={row} changed={pcCrossed.includes(row.id)} />
                ))}
              </ul>

              <div
                className={`mt-4 rounded-xl border p-4 ${adviceChanged ? `border-amber-400/60 ${HIGHLIGHT}` : "border-cf-line bg-cf-deep/40"}`}
                data-testid="advice-conclusion"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  What that one rate alone would conclude {adviceChanged ? <ChangedTag /> : null}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-zinc-200">{pc.advice.text}</p>
              </div>

              <div className="mt-4">
                <h3 className="text-sm font-semibold text-zinc-100">
                  Why one benchmark alone cannot rule you out
                </h3>
                <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-zinc-300">
                  {pc.whyOneRateIsNotEnough.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ol>
              </div>
            </>
          )}

          <p className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4 text-sm leading-relaxed text-zinc-200">
            <span className="font-medium text-emerald-300">Against the rate in force now. </span>
            {pc.currentText}
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            <li>
              <OfficialLink href={PENSION_CREDIT.whatYoullGetUrl}>GOV.UK: what you&apos;ll get</OfficialLink>
            </li>
            <li>
              <OfficialLink href={PENSION_CREDIT.eligibilityUrl}>GOV.UK: eligibility</OfficialLink>
            </li>
            <li>
              <OfficialLink href={PENSION_CREDIT.applyUrl}>GOV.UK: how to claim</OfficialLink>
            </li>
            {PENSION_CREDIT.periods.map((p) => {
              const source = PENSION_CREDIT.sources[p.id];
              return (
                <li key={p.id}>
                  <OfficialLink href={source.url}>{source.title}</OfficialLink>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">
            Rates read on {PENSION_CREDIT.extrasSource.readOn}. Information, not
            advice; only the Pension Service decides a claim.
          </p>
        </section>

        {/* ------------------------------------------------------------ Card 2 */}
        <section
          aria-labelledby="card-abroad-heading"
          data-testid="card-abroad"
          className="rounded-2xl border border-cf-line bg-cf-raised p-5 sm:p-6"
        >
          <p className="font-mono text-xs tracking-widest text-cf-gold">Card 2</p>
          <h2 id="card-abroad-heading" className="mt-2 text-xl font-semibold text-zinc-50">
            I also had an account in another country
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Unclaimed balances held by an official body
          </p>

          <div className="no-print mt-5">
            <label htmlFor="uc-country" className="text-sm font-medium text-zinc-200">
              Country
            </label>
            <select
              id="uc-country"
              value={countryId}
              onChange={(e) => applyCountry(e.target.value)}
              className="mt-1 w-full rounded-lg border border-cf-line bg-cf-deep px-3 py-2 text-zinc-100 focus:border-amber-400/60 focus:outline-none"
            >
              {UNCLAIMED_RECORDS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.country} · {p.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-zinc-500">
              {UNCLAIMED_RECORDS.length} countries have an unclaimed-balance record in
              the CivicClaim catalog. The example starts in Canada.
            </p>
          </div>

          {isCanada ? (
            <fieldset className="no-print mt-4">
              <legend className="text-sm font-medium text-zinc-200">
                Balance in the Canadian account
              </legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    ["below", `${cad(BALANCE_EXAMPLES.below)}`],
                    ["at-or-above", `${cad(BALANCE_EXAMPLES["at-or-above"])}`],
                    ["unknown", "Unknown"],
                  ] as const
                ).map(([value, label]) => (
                  <label
                    key={value}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                      choice === value
                        ? "border-amber-400/60 bg-amber-400/[0.09] text-amber-100"
                        : "border-cf-line bg-cf-deep/40 text-zinc-300 hover:border-amber-400/30"
                    }`}
                  >
                    <input
                      type="radio"
                      name="uc-balance"
                      value={value}
                      checked={choice === value}
                      onChange={() => applyChoice(value)}
                      className="accent-amber-400"
                    />
                    {label}
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-zinc-500">
                Amount examples only. Never enter an account number here or on
                any search that is not the official one.
              </p>
            </fieldset>
          ) : null}

          <p role="status" aria-live="polite" className="no-print mt-3 text-sm text-zinc-400">
            {ucNote ?? "Change the amount or the country to see what moves."}
          </p>

          {isCanada ? (
            <div
              className={`mt-4 rounded-xl border p-4 ${ucChanged ? `border-amber-400/60 ${HIGHLIGHT}` : "border-cf-line bg-cf-deep/40"}`}
              data-testid="holding-conclusion"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Bank of Canada holding period {ucChanged ? <ChangedTag /> : null}
              </p>
              <p className="mt-1 text-lg font-semibold text-zinc-50">{uc.headline}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-zinc-300">
                {uc.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                The period is counted from the transfer to the Bank of Canada. The
                holding period is not an entitlement: you must still prove the
                balance is yours.
              </p>
            </div>
          ) : (
            <div className={`mt-4 rounded-xl border p-4 ${ucChanged ? `border-amber-400/60 ${HIGHLIGHT}` : "border-cf-line bg-cf-deep/40"}`}>
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                {record.country} record {ucChanged ? <ChangedTag /> : null}
              </p>
              <p className="mt-1 text-lg font-semibold text-zinc-50">{record.name}</p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">{record.amount}</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-300">{record.deadlines}</p>
              <p className="mt-2 text-xs text-zinc-500">
                Source checked {record.verification.lastChecked}.
              </p>
            </div>
          )}

          <div className="mt-4 rounded-xl border border-cf-line bg-cf-deep/40 p-4 text-sm leading-relaxed text-zinc-300">
            <p>
              <span className="font-medium text-zinc-100">The cards are independent.</span>{" "}
              This page has no connection to any government registry and searches
              no database. A Pension Credit application and a claim for a balance
              abroad are separate processes, run by different authorities in
              different countries; filing one does not file the other.
            </p>
          </div>

          <ul className="mt-3 space-y-1 text-sm">
            <li>
              <OfficialLink href={record.applyUrl}>
                Official search: {record.country}
              </OfficialLink>
            </li>
            <li>
              <OfficialLink href={record.sourceUrl}>{record.agency}</OfficialLink>
            </li>
            {isCanada ? (
              <li>
                <OfficialLink href={UNCLAIMED_BALANCES.source.url}>
                  {UNCLAIMED_BALANCES.source.title}
                </OfficialLink>
              </li>
            ) : null}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">
            Rules read on {UNCLAIMED_BALANCES.source.readOn}. Information, not
            advice.
          </p>
        </section>
      </div>

      <div className="no-print mt-8 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg border border-cf-line bg-cf-deep/60 px-4 py-2 text-sm font-medium text-zinc-200 hover:border-cf-cyan/40 hover:text-cf-cyan"
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          Print summary
        </button>
        <span className="text-xs text-zinc-500">
          Prints the two cards as they stand now. Nothing is sent anywhere.
        </span>
      </div>

      <section
        aria-labelledby="summary-heading"
        className="print-plain mt-8 rounded-2xl border border-cf-line bg-cf-raised p-5"
      >
        <h2 id="summary-heading" className="text-lg font-semibold text-zinc-50">
          Summary
        </h2>
        <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-zinc-300">
          {summary.map((line) => (
            <li key={line} className={line.startsWith("  ") ? "pl-4" : "font-medium text-zinc-100"}>
              {line.trim()}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function RateLine({ row, changed }: { row: RateRow; changed: boolean }) {
  const tone =
    row.kind === "current" ? "text-emerald-300" : row.kind === "proposed" ? "text-amber-300" : "text-zinc-400";
  return (
    <li
      className={`rounded-xl border p-3 ${changed ? `border-amber-400/60 ${HIGHLIGHT}` : "border-cf-line bg-cf-deep/40"}`}
      data-testid={`rate-row-${row.id}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="font-mono text-sm text-zinc-100">
          {row.label} · {gbp(row.rate)}
        </span>
        <span className={`text-xs ${tone}`}>
          {row.status}
          {changed ? <ChangedTag /> : null}
        </span>
      </div>
      <p className="mt-1 text-sm text-zinc-300">{row.conclusion}</p>
    </li>
  );
}
