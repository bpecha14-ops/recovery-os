/**
 * CivicClaim — plain-language reasons for one matching result.
 *
 * The eligibility engine reports "satisfied" for every dimension it does
 * not constrain, because an absent requirement can never fail. A program
 * with no household rule therefore reports household: true, and printing
 * "Household with children: satisfied" to someone who answered "No" reads
 * as a contradiction. Only a requirement the program really states belongs
 * in the explanation; the verdict itself is left exactly as the engine
 * computed it.
 */

import type { CriterionKey, MatchResult } from "./eligibility-engine";
import type { Program } from "./programs-data";

const LABELS: Record<CriterionKey, string> = {
  country: "Country",
  residency: "Residency status",
  age: "Age",
  income: "Income band",
  household: "Household with children",
  employment: "Employment",
  situation: "Life situation",
  housing: "Housing",
};

function requiresAnyOf(list: string[] | undefined): boolean {
  return !!list && list.length > 0 && !list.includes("any");
}

/** True when the program's own criteria state a real requirement on this dimension. */
export function criterionConstrained(
  criteria: Program["criteria"],
  key: CriterionKey
): boolean {
  switch (key) {
    case "country":
      return true;
    case "residency":
      return requiresAnyOf(criteria.residency);
    case "age":
      return criteria.ageMin !== undefined || criteria.ageMax !== undefined;
    case "income":
      return criteria.income === "low";
    case "household":
      return criteria.household === "children";
    case "employment":
      return requiresAnyOf(criteria.employment);
    case "situation":
      return (criteria.situations?.length ?? 0) > 0;
    case "housing":
      return criteria.housing === "renter";
  }
}

export function reasonText(key: CriterionKey, ok: boolean | null): string {
  const label = LABELS[key];
  if (ok === true) return `${label}: satisfied`;
  if (ok === null) return `${label}: needs confirmation`;
  return `${label}: not satisfied for this program`;
}

/** Requirements the program states and the answers satisfy, in question order. */
export function satisfiedReasons(m: MatchResult): string[] {
  return m.criteria
    .filter((c) => c.key !== "country" && c.ok === true && criterionConstrained(m.program.criteria, c.key))
    .map((c) => reasonText(c.key, true));
}

/** Requirements the answers do not meet, in question order. */
export function unmetReasons(m: MatchResult): string[] {
  return m.unmet.map((c) => reasonText(c.key, false));
}
