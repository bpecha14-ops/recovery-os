/**
 * CivicClaim — /check-advice, the arithmetic behind the two cards.
 *
 * Everything here is plain arithmetic on the published reference values
 * and on numbers the visitor types. It runs in the browser, sends nothing,
 * and is not an eligibility decision: a card shows how one published rate
 * compares with one weekly income, and says plainly why that comparison
 * cannot settle a claim.
 */

import {
  PENSION_CREDIT,
  UNCLAIMED_BALANCES,
  cad,
  gbp,
  type PeriodRate,
} from "./reference-values";

export const FICTIONAL = {
  name: "Sam",
  age: 70,
  /** pounds a week, State Pension plus works pension in the example */
  weeklyIncome: 230,
  /** the rate an outdated leaflet would quote */
  quotedPeriod: "2025-26" as PeriodId,
  /** the balance in the former Canadian account, used as the amount example */
  balance: 999,
};

export type PeriodId = "2025-26" | "2026-27" | "2027-28";

export interface RateRow {
  id: PeriodId;
  label: string;
  kind: PeriodRate["kind"];
  rate: number;
  /** income minus rate: positive when the income is above the rate */
  gap: number;
  relation: "above" | "below" | "equal";
  status: string;
  /** stable wording of the comparison, used to tell what changed */
  conclusion: string;
}

export interface PensionCreditComparison {
  income: number;
  rows: RateRow[];
  quoted: PeriodId;
  /** the conclusion advice based on the quoted rate alone would reach */
  advice: { verdict: "rules-out" | "does-not-rule-out"; text: string };
  /** the same income against the rate in force today */
  current: RateRow;
  /** what the comparison with the current rate does and does not show */
  currentText: string;
  whyOneRateIsNotEnough: string[];
}

export type BalanceChoice = "below" | "at-or-above" | "unknown";

/** The balance examples the page offers; `unknown` has no amount on purpose. */
export const BALANCE_EXAMPLES: Record<Exclude<BalanceChoice, "unknown">, number> = {
  below: 999,
  "at-or-above": 1000,
};

export interface UnclaimedConclusion {
  choice: BalanceChoice;
  amount: number | null;
  years: number[];
  headline: string;
  lines: string[];
  conclusion: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const PERIOD_STATUS: Record<PeriodRate["kind"], string> = {
  historical: "earlier tax year",
  current: "in force now",
  proposed: "proposed, not in force",
};

export function rateRow(period: PeriodRate, income: number): RateRow {
  const gap = round2(income - period.single);
  const relation = gap > 0 ? "above" : gap < 0 ? "below" : "equal";
  const magnitude = gbp(Math.abs(gap));
  const comparison =
    relation === "above"
      ? `${gbp(income)} is ${magnitude} above ${gbp(period.single)}`
      : relation === "below"
        ? `${gbp(income)} is ${magnitude} below ${gbp(period.single)}`
        : `${gbp(income)} equals ${gbp(period.single)}`;
  return {
    id: period.id as PeriodId,
    label: period.label,
    kind: period.kind,
    rate: period.single,
    gap,
    relation,
    status: PERIOD_STATUS[period.kind],
    conclusion: comparison,
  };
}

/** Compares one weekly income with each published standard minimum guarantee for a single person. */
export function comparePensionCredit(income: number, quoted: PeriodId): PensionCreditComparison {
  const safe = Number.isFinite(income) && income > 0 ? round2(income) : 0;
  const rows = PENSION_CREDIT.periods.map((p) => rateRow(p, safe));
  const quotedRow = rows.find((r) => r.id === quoted) ?? rows[0];
  const current = rows.find((r) => r.kind === "current") ?? rows[0];
  const extras = PENSION_CREDIT.extras;

  const advice =
    quotedRow.relation === "below"
      ? ({
          verdict: "does-not-rule-out",
          text: `The ${quotedRow.label} rate alone would not rule you out: ${quotedRow.conclusion}. It still says nothing about savings, extra amounts or whether you qualify.`,
        } as const)
      : ({
          verdict: "rules-out",
          text: `The ${quotedRow.label} rate alone would rule you out: ${quotedRow.conclusion}. That conclusion rests on one rate from one tax year.`,
        } as const);

  const currentLine =
    current.relation === "below"
      ? `The rate in force now is ${gbp(current.rate)} (${current.label}). ${current.conclusion}, so against the standard amount alone Pension Credit could top your income up to ${gbp(current.rate)}: up to ${gbp(-current.gap)} a week. This is arithmetic on the published rate, not an award.`
      : `The rate in force now is ${gbp(current.rate)} (${current.label}). ${current.conclusion}.`;

  const relationText = (row: RateRow) =>
    row.relation === "equal" ? "equal to it" : `${gbp(Math.abs(row.gap))} ${row.relation} it`;

  const whyOneRateIsNotEnough = [
    `The standard rate changes with each tax year: against ${rows[0].label} (${gbp(rows[0].rate)}) your income is ${relationText(rows[0])}, against ${rows[1].label} (${gbp(rows[1].rate)}) it is ${relationText(rows[1])}.`,
    `${gbp(current.rate)} is the standard amount for a single person. GOV.UK lists extra amounts for other responsibilities and costs: ${gbp(extras.severeDisability)} a week for a severe disability, ${gbp(extras.caringForAnotherAdult)} for caring for another adult and ${gbp(extras.perChild)} for each child you are responsible for. Someone who gets one of these is measured against a higher amount: for example ${gbp(current.rate)} + ${gbp(extras.severeDisability)} = ${gbp(round2(current.rate + extras.severeDisability))} a week.`,
    `${gbp(rows[2].rate)} for ${rows[2].label} is proposed and not in force; a leaflet cannot apply it today.`,
    "Only the Pension Service decides a claim. This comparison does not look at savings, housing costs or anything else the application asks for.",
  ];

  return { income: safe, rows, quoted, advice, current, currentText: currentLine, whyOneRateIsNotEnough };
}

/** How long the Bank of Canada holds a balance, for the chosen amount example. */
export function unclaimedConclusion(choice: BalanceChoice): UnclaimedConclusion {
  const u = UNCLAIMED_BALANCES;
  const threshold = cad(u.threshold);
  if (choice === "below") {
    const amount = BALANCE_EXAMPLES.below;
    return {
      choice,
      amount,
      years: [u.belowYears],
      headline: `Held for ${u.belowYears} years`,
      lines: [
        `${cad(amount)} is under ${threshold}, so the Bank of Canada holds it for ${u.belowYears} years.`,
        `The ${u.atOrAboveYears}-year period does not apply to this balance: it starts at ${threshold}.`,
      ],
      conclusion: `under ${threshold}: ${u.belowYears} years`,
    };
  }
  if (choice === "at-or-above") {
    const amount = BALANCE_EXAMPLES["at-or-above"];
    return {
      choice,
      amount,
      years: [u.atOrAboveYears],
      headline: `Held for ${u.atOrAboveYears} years`,
      lines: [
        `${cad(amount)} is ${threshold} or more, so the Bank of Canada holds it for ${u.atOrAboveYears} years.`,
        `One dollar less (${cad(amount - 1)}) would be held for ${u.belowYears} years instead.`,
      ],
      conclusion: `${threshold} or more: ${u.atOrAboveYears} years`,
    };
  }
  return {
    choice,
    amount: null,
    years: [u.belowYears, u.atOrAboveYears],
    headline: `Held for ${u.belowYears} or ${u.atOrAboveYears} years`,
    lines: [
      `The amount is unknown, so both rules apply: under ${threshold} the balance is held for ${u.belowYears} years, ${threshold} or more for ${u.atOrAboveYears} years.`,
      "Do not guess an amount to settle this. Search the official claim tool by name; this page never asks for an account number.",
    ],
    conclusion: `amount unknown: ${u.belowYears} or ${u.atOrAboveYears} years`,
  };
}

/** Plain-text summary of both cards, for the print view. */
export function checkAdviceLines(pc: PensionCreditComparison, uc: UnclaimedConclusion, secondCard: string): string[] {
  return [
    "CivicClaim — check advice summary (fictional example, client-side only)",
    `Card 1 — England, Pension Credit. Weekly income ${gbp(pc.income)}.`,
    ...pc.rows.map((r) => `  ${r.label} ${gbp(r.rate)} (${r.status}): ${r.conclusion}`),
    `  Advice based on the ${pc.quoted.replace("-", "/")} rate alone: ${pc.advice.text}`,
    `Card 2 — ${secondCard}.`,
    ...uc.lines.map((l) => `  ${l}`),
    "The two cards are independent. No account number is asked for or entered. Nothing was sent from this browser.",
  ];
}

/** Indexes at which two lists of conclusions differ. */
export function changedIndexes(before: string[], after: string[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < after.length; i += 1) if (before[i] !== after[i]) out.push(i);
  return out;
}
