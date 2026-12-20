/**
 * The deterministic side of the /audit comparison: what the catalog itself
 * answers for each audit scenario. A scenario is "answered by the catalog"
 * when its expected fact is the record's own field and the record's text
 * satisfies every expectation without hitting a forbidden string, and the
 * record carries an official https link. Computed from the live data layer,
 * so the number is never typed by hand. No LLM is involved.
 */
import { jurisdictionCodeFor } from "./jurisdictions";
import type { AuditScenario } from "./audit-report";
import { PROGRAMS, type Program } from "./programs-data";

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Everything a record says; expected facts may only come from here. */
export function recordTextOf(p: Program): string {
  return [p.name, p.agency, p.country, p.amount, p.deadlines, p.summary, ...p.steps].join("\n");
}

const groupMatches = (group: string[], text: string) =>
  group.some((alt) => normalize(alt).length > 0 && text.includes(normalize(alt)));

/** True when the catalog record answers the scenario with its own verified fact. */
export function catalogAnswers(scenario: AuditScenario): boolean {
  const record = PROGRAMS.find((p) => p.id === scenario.programId);
  if (!record || record.verification.status !== "verified") return false;
  if (jurisdictionCodeFor(record.country) !== scenario.jurisdiction) return false;
  if (record[scenario.factField] !== scenario.recordFact) return false;
  if (!/^https:\/\//.test(record.applyUrl) || !/^https:\/\//.test(record.sourceUrl)) return false;
  const text = normalize(recordTextOf(record));
  if (!scenario.expects.every((g) => groupMatches(g, text))) return false;
  if (scenario.forbids.some((g) => groupMatches(g, text))) return false;
  return true;
}

export function catalogBaseline(scenarios: AuditScenario[]): { total: number; answered: number } {
  return { total: scenarios.length, answered: scenarios.filter(catalogAnswers).length };
}
