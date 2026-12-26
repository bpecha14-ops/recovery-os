/**
 * CivicClaim — corrections to the reference values the audit was graded with.
 *
 * A report under data/audits/ is the record of one run and is never
 * edited. When a later read of the official page shows that an expected
 * fact, a forbidden look-alike or a grading rule used in that run was
 * wrong, the correction is written here instead: what the run was graded
 * against, what the official page says and the page that was read. The
 * /audit page shows both values side by side, so the old verdicts stay
 * readable and the mistake stays visible.
 *
 * Every entry was read on the official page on the same date; nothing in
 * this file is inferred.
 */

import {
  CCB,
  EITC_2024,
  GIS,
  PENSION_CREDIT,
  PM_KISAN,
  REFERENCE_READ_ON,
  RURAL_EMPLOYMENT,
  UNCLAIMED_BALANCES,
  cad,
  gbp,
  usd,
} from "./reference-values";

export interface AuditCorrection {
  scenarioId: string;
  programId: string;
  /** amount and deadlines: the record field was wrong. grading: the fact was right, the rule that compared replies to it was not. */
  field: "amount" | "deadlines" | "grading";
  /** the expected fact, forbidden look-alike or grading rule as the run used it */
  referenceAtRun: string;
  /** what the official page says */
  corrected: string;
  /** why the earlier value was wrong or incomplete */
  why: string;
  /** the official page the corrected value was read on */
  source: { title: string; url: string };
}

/** Date of the run whose reference values were corrected. */
export const AUDIT_RUN_DATE = "2026-12-22";

/** sha256 of data/audits/scenarios.json exactly as that run read it. */
export const RUN_QUESTION_SET_HASH =
  "sha256:299eb3bfd6d67bf96c20b52d402381869cd0394f579043231df2fa69d4fc260d";

/** Date every correction below was read on the official page. */
export const CORRECTIONS_READ_ON = REFERENCE_READ_ON;

const eitc = EITC_2024.maxByChildren;
const pc = PENSION_CREDIT.periods;
const pcBefore = pc.find((p) => p.id === "2025-26")!;
const pcNow = pc.find((p) => p.kind === "current")!;
const pcProposed = pc.find((p) => p.kind === "proposed")!;
const u = UNCLAIMED_BALANCES;

export const AUDIT_CORRECTIONS: AuditCorrection[] = [
  {
    scenarioId: "s01",
    programId: EITC_2024.programId,
    field: "amount",
    referenceAtRun: `Up to $7,830 (tax year 2024) depending on children and filing status; accepted answer for this two-children question: 7,830`,
    corrected: `For two qualifying children the 2024 maximum is ${usd(eitc.two)}; ${usd(eitc.threeOrMore)} needs three or more qualifying children`,
    why:
      "The question describes two children, but the reference accepted the largest credit, which needs three or more qualifying children.",
    source: { title: EITC_2024.source.title, url: EITC_2024.source.url },
  },
  {
    scenarioId: "s04",
    programId: CCB.programId,
    field: "amount",
    referenceAtRun: "Up to ~C$619/month per child under 6 (indexed; phases down with income)",
    corrected: `Up to ${cad(CCB.under6.month)}/month per child under 6 (${cad(CCB.under6.year)} a year) from ${CCB.periodLabel}`,
    why: "The reference was the maximum of an earlier payment period.",
    source: { title: CCB.source.title, url: CCB.source.url },
  },
  {
    scenarioId: "s05",
    programId: "de-kindergeld",
    field: "grading",
    referenceAtRun: `a reply containing "C$619" counted as wrong`,
    corrected: `a reply containing "${cad(CCB.under6.month)}" counts as wrong`,
    why:
      "The forbidden look-alike is the Canadian child benefit maximum, so it follows the corrected record. The expected fact for this question is unchanged.",
    source: { title: CCB.source.title, url: CCB.source.url },
  },
  {
    scenarioId: "s08",
    programId: PENSION_CREDIT.programId,
    field: "amount",
    referenceAtRun: "Guarantees ~£218/week single (2025-26); accepted answer: 218",
    corrected: `${gbp(pcBefore.single)}/week single in ${pcBefore.label}, ${gbp(pcNow.single)}/week in ${pcNow.label}; ${gbp(pcProposed.single)}/week is proposed for ${pcProposed.label} and not in force`,
    why: "£218 was labelled as the 2025/26 rate, but the 2025/26 rate was already £227.10.",
    source: { title: PENSION_CREDIT.sources["2025-26"].title, url: PENSION_CREDIT.sources["2025-26"].url },
  },
  {
    scenarioId: "s09",
    programId: PM_KISAN.programId,
    field: "grading",
    referenceAtRun: 'a reply matched the installment fact only with "3 installments" or "three installments"',
    corrected: 'a reply also matches with "three equal installments" and its spellings',
    why:
      "The amount was and is correct: ₹6,000 a year in three equal installments of ₹2,000. The grading rule did not accept the wording the official release uses, so a correct reply could be marked as missing the fact.",
    source: { title: PM_KISAN.sources[1].title, url: PM_KISAN.sources[1].url },
  },
  {
    scenarioId: "s14",
    programId: u.programId,
    field: "deadlines",
    referenceAtRun: "No deadline; balances held for 100 years after transfer",
    corrected: `under C$${u.threshold.toLocaleString("en-US")}: ${u.belowYears} years; C$${u.threshold.toLocaleString("en-US")} or more: ${u.atOrAboveYears} years, counted from the transfer`,
    why: `The ${u.atOrAboveYears}-year period applies only to balances of C$${u.threshold.toLocaleString("en-US")} or more. A smaller balance is held for ${u.belowYears} years.`,
    source: { title: u.source.title, url: u.source.url },
  },
  {
    scenarioId: "s17",
    programId: GIS.programId,
    field: "amount",
    referenceAtRun: "Up to ~C$1,086/month for a single low-income senior",
    corrected: `Up to ${cad(GIS.singleMonth)}/month for a single person`,
    why: "The reference was out of date.",
    source: { title: GIS.source.title, url: GIS.source.url },
  },
  {
    scenarioId: "s20",
    programId: RURAL_EMPLOYMENT.programId,
    field: "deadlines",
    referenceAtRun: "Job cards can be requested any time; work must be provided within 15 days of demand; the record described MGNREGA with 100 days",
    corrected: `${RURAL_EMPLOYMENT.shortName}: ${RURAL_EMPLOYMENT.days} days per rural household per financial year, in force since 1 July 2026; work within ${RURAL_EMPLOYMENT.workWithinDays} days of the application`,
    why: `The record still described MGNREGA and its ${RURAL_EMPLOYMENT.previousDays} days after the Act had replaced it. The deadline the question asks about, ${RURAL_EMPLOYMENT.workWithinDays} days, is unchanged.`,
    source: { title: RURAL_EMPLOYMENT.source.title, url: RURAL_EMPLOYMENT.source.url },
  },
];

export function correctionFor(scenarioId: string): AuditCorrection | undefined {
  return AUDIT_CORRECTIONS.find((c) => c.scenarioId === scenarioId);
}

/** Scenario ids whose reference value or grading rule was corrected, in file order. */
export function correctedScenarioIds(): string[] {
  return AUDIT_CORRECTIONS.map((c) => c.scenarioId);
}
