#!/usr/bin/env node
/**
 * CivicClaim — external reference-case harness (12 cases: GB01-GB04,
 * CA01-CA04, US01-US04).
 *
 * The case file is TEST INPUT ONLY. It is read here, at run time, by this
 * script; nothing from it is imported into the app, the data layer or the
 * rule pack. The app's own logic is loaded unchanged from src/lib and each
 * case is compared with what that logic returns.
 *
 * Verdicts, one per case, never inferred:
 *   PASS        every check in the case matched the production logic
 *   FAIL        at least one check did not match (the first mismatch is reported)
 *   UNSUPPORTED the case asks for something the production logic has no
 *               record or rule for (a country with no catalog records, an
 *               unknown program id), so there is nothing to compare
 *   NOT RUN     no case file was supplied, or the case id is absent from it
 *
 * Case file format (JSON array or { "cases": [...] }):
 *   {
 *     "id": "GB01",
 *     "country": "United Kingdom",              // data-layer country name or ISO code
 *     "answers": { "age": 70, "residency": "citizen", "income": "low",
 *                  "household": "no-children", "employment": "retired",
 *                  "situations": ["senior"], "housing": "renter" },
 *     "expect": {
 *       "programId": "uk-pension-credit",       // required
 *       "verdict": "match" | "near-miss" | "no",
 *       "amountContains": ["£238.00"],          // each must appear in the record's amount
 *       "amountExcludes": ["218"],              // none may appear in the record's amount
 *       "deadlinesContains": ["..."],
 *       "applyUrl": "https://www.gov.uk/...",
 *       "reasonsInclude": ["Age: satisfied"],   // wizard explanation of a match
 *       "reasonsExclude": ["Household with children: satisfied"],
 *       "holdingYears": { "amount": 999, "years": [30] },   // amount null = unknown
 *       "amountsInclude": ["£227.10"]           // reference-values text of the record
 *     }
 *   }
 *
 * Usage: node scripts/run-cases-12.mjs [path/to/CivicClaim_12_Cases.json]
 * Output: table on stdout, download/CivicClaim_12_Cases_result.{json,md}
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createJiti } from "jiti";

const ROOT = "/home/z/my-project";
const CASE_IDS = ["GB01", "GB02", "GB03", "GB04", "CA01", "CA02", "CA03", "CA04", "US01", "US02", "US03", "US04"];
const DEFAULT_INPUT = join(ROOT, "upload", "CivicClaim_12_Cases.json");
const OUT_DIR = join(ROOT, "download");
const input = process.argv[2] ?? DEFAULT_INPUT;

const jiti = createJiti(import.meta.url, { interopDefault: true });
const engine = await jiti.import(join(ROOT, "src/lib/eligibility-engine.ts"));
const reasons = await jiti.import(join(ROOT, "src/lib/eligibility-reasons.ts"));
const data = await jiti.import(join(ROOT, "src/lib/programs-data.ts"));
const refs = await jiti.import(join(ROOT, "src/lib/reference-values.ts"));
const world = await jiti.import(join(ROOT, "src/lib/world-registry.ts"));

/** ISO 3166 codes the world registry stores under a different code. */
const CODE_ALIASES = { GB: "UK" };

function resolveCountry(value) {
  if (typeof value !== "string") return null;
  const byName = data.PROGRAMS.find((p) => p.country.toLowerCase() === value.toLowerCase());
  if (byName) return byName.country;
  const code = CODE_ALIASES[value.toUpperCase()] ?? value.toUpperCase();
  const entry = world.WORLD_COUNTRIES.find((c) => c.code === code || c.name.toLowerCase() === value.toLowerCase());
  return entry ? entry.name : null;
}

function buildProfile(testCase, country) {
  const a = testCase.answers ?? {};
  const region = data.REGIONS.find((r) => r.countries.includes(country));
  return {
    region: region?.code ?? null,
    country,
    categories: [],
    age: typeof a.age === "number" ? a.age : null,
    residency: a.residency ?? null,
    income: a.income ?? null,
    household: a.household ?? null,
    employment: a.employment ?? null,
    situations: Array.isArray(a.situations) ? a.situations : [],
    housing: a.housing ?? null,
  };
}

function runCase(testCase) {
  const id = testCase?.id;
  const expect = testCase?.expect ?? {};
  if (!id || typeof id !== "string") return { id: String(id), verdict: "FAIL", detail: "case has no id" };
  const country = resolveCountry(testCase.country);
  if (!country) {
    return { id, verdict: "UNSUPPORTED", detail: `country "${testCase.country}" is not in the catalog` };
  }
  const program = data.PROGRAMS.find((p) => p.id === expect.programId && p.country === country);
  if (!program) {
    return {
      id,
      verdict: "UNSUPPORTED",
      detail: `no catalog record "${expect.programId}" for ${country}`,
    };
  }

  const profile = buildProfile(testCase, country);
  const result = engine.evaluateProgram(program, profile);
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

  if (expect.verdict !== undefined) {
    check("verdict", result.verdict === expect.verdict, `expected ${expect.verdict}, got ${result.verdict}`);
  }
  for (const s of expect.amountContains ?? []) {
    check("amountContains", String(program.amount).includes(s), `"${s}" not in amount`);
  }
  for (const s of expect.amountExcludes ?? []) {
    check("amountExcludes", !String(program.amount).includes(s), `"${s}" is in amount`);
  }
  for (const s of expect.deadlinesContains ?? []) {
    check("deadlinesContains", String(program.deadlines).includes(s), `"${s}" not in deadlines`);
  }
  if (expect.applyUrl !== undefined) {
    check("applyUrl", program.applyUrl === expect.applyUrl, `expected ${expect.applyUrl}, got ${program.applyUrl}`);
  }
  const listed = reasons.satisfiedReasons(result);
  for (const s of expect.reasonsInclude ?? []) {
    check("reasonsInclude", listed.includes(s), `"${s}" not in the explanation`);
  }
  for (const s of expect.reasonsExclude ?? []) {
    check("reasonsExclude", !listed.includes(s), `"${s}" is in the explanation`);
  }
  if (expect.holdingYears) {
    const got = refs.holdingYears(expect.holdingYears.amount).years;
    const want = expect.holdingYears.years;
    check(
      "holdingYears",
      Array.isArray(want) && got.length === want.length && got.every((y, i) => y === want[i]),
      `expected [${want}], got [${got}]`,
    );
  }
  if (Array.isArray(expect.amountsInclude) && expect.amountsInclude.length > 0) {
    const text = [
      refs.pensionCreditAmount(),
      refs.unclaimedBalanceDeadlines(),
      refs.eitcAmount(),
      refs.ccbAmount(),
      refs.gisAmount(),
      refs.ruralEmploymentAmount(),
      refs.ruralEmploymentDeadlines(),
      refs.pmKisanDeadlines(),
    ].join("\n");
    for (const s of expect.amountsInclude) {
      check("amountsInclude", text.includes(s), `"${s}" not in the reference values`);
    }
  }
  const rendered = [...listed, ...reasons.unmetReasons(result), program.amount, program.deadlines].join("\n");
  check("noRawKeys", !/civic\.wizard\./.test(rendered), "a raw dictionary key was rendered");

  const failed = checks.filter((c) => !c.ok);
  return failed.length === 0
    ? { id, verdict: "PASS", checks: checks.length, detail: `${checks.length} checks against ${program.id}` }
    : { id, verdict: "FAIL", checks: checks.length, detail: `${failed[0].name}: ${failed[0].detail}` };
}

let rows;
let source;
if (existsSync(input)) {
  source = input.replace(ROOT + "/", "");
  const parsed = JSON.parse(readFileSync(input, "utf8"));
  const cases = Array.isArray(parsed) ? parsed : parsed.cases;
  if (!Array.isArray(cases)) throw new Error("case file: expected an array or an object with a `cases` array");
  const seen = new Set();
  rows = CASE_IDS.map((id) => {
    const found = cases.filter((c) => c && c.id === id);
    if (found.length === 0) return { id, verdict: "NOT RUN", detail: `case ${id} is not in the file` };
    seen.add(id);
    return found.length === 1 ? runCase(found[0]) : { id, verdict: "FAIL", detail: "case id occurs more than once" };
  });
  const extra = cases.filter((c) => c && !CASE_IDS.includes(c.id)).map((c) => c.id);
  for (const id of extra) rows.push({ id, verdict: "NOT RUN", detail: "not one of the 12 reference cases" });
} else {
  source = null;
  rows = CASE_IDS.map((id) => ({
    id,
    verdict: "NOT RUN",
    detail: "CivicClaim_12_Cases.json was not supplied to this environment",
  }));
}

const counts = {};
for (const row of rows) counts[row.verdict] = (counts[row.verdict] ?? 0) + 1;
const table = [
  "| Case | Result | Detail |",
  "| --- | --- | --- |",
  ...rows.map((r) => `| ${r.id} | ${r.verdict} | ${r.detail ?? ""} |`),
].join("\n");

mkdirSync(OUT_DIR, { recursive: true });
const stamp = new Date().toISOString();
writeFileSync(
  join(OUT_DIR, "CivicClaim_12_Cases_result.json"),
  `${JSON.stringify({ generatedAt: stamp, input: source, counts, rows }, null, 2)}\n`,
);
writeFileSync(
  join(OUT_DIR, "CivicClaim_12_Cases_result.md"),
  `# CivicClaim 12 reference cases — result\n\nRun: ${stamp}\nInput: ${source ?? "not supplied"}\n\n${table}\n\nCounts: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}\n`,
);

console.log(table);
console.log(`\ninput: ${source ?? "not supplied"}`);
console.log(`counts: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}`);
