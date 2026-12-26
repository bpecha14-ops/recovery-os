/**
 * Regressions for the wizard explanation, the dictionary lookup, the
 * corrected reference values and the honesty notices on /audit and /health.
 *
 * Each test pins a defect that shipped: raw dictionary keys rendered as
 * option labels, "Household with children: satisfied" shown to a person who
 * answered "No children", a fixed question count on the homepage, stale
 * reference values, and an audit score presented without its caveats.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { humanizeKey, lookup, pathSegments } from "@/lib/i18n/lookup";
import {
  criterionConstrained,
  reasonText,
  satisfiedReasons,
  unmetReasons,
} from "@/lib/eligibility-reasons";
import { evaluateProgram, findMatches, type Profile } from "@/lib/eligibility-engine";
import { PROGRAMS } from "@/lib/programs-data";
import { getProgram } from "@/lib/rights-packages";
import {
  CCB,
  EITC_2024,
  GIS,
  PENSION_CREDIT,
  REFERENCE_READ_ON,
  RURAL_EMPLOYMENT,
  UNCLAIMED_BALANCES,
  ccbAmount,
  eitcAmount,
  gisAmount,
  holdingYears,
  pensionCreditAmount,
  ruralEmploymentAmount,
  unclaimedBalanceDeadlines,
} from "@/lib/reference-values";
import {
  AUDIT_CORRECTIONS,
  RUN_QUESTION_SET_HASH,
  correctionFor,
} from "@/lib/audit-corrections";
import { loadAuditScenarios } from "@/lib/audit-loader";
import { loadRulePack } from "@/lib/rule-pack";
import {
  BALANCE_EXAMPLES,
  changedIndexes,
  checkAdviceLines,
  comparePensionCredit,
  unclaimedConclusion,
} from "@/lib/check-advice";

const root = process.cwd();
const wizardSource = readFileSync(
  join(root, "src/components/recovery/eligibility-wizard.tsx"),
  "utf8",
);

/** The walk from the request: Europe → United Kingdom → Pensions → 70 → citizen → low income → no children → retired → senior → renting. */
const ukWalk: Profile = {
  region: "EU",
  country: "United Kingdom",
  categories: ["pension"],
  age: 70,
  residency: "citizen",
  income: "low",
  household: "no-children",
  employment: "retired",
  situations: ["senior"],
  housing: "renter",
};

describe("dictionary lookup understands bracket notation", () => {
  it("splits dot paths, quoted brackets and numeric indexes", () => {
    expect(pathSegments("hero.title")).toEqual(["hero", "title"]);
    expect(pathSegments("a.b['c-d'].e")).toEqual(["a", "b", "c-d", "e"]);
    expect(pathSegments('a.b["c-d"]')).toEqual(["a", "b", "c-d"]);
    expect(pathSegments("how.steps[0].title")).toEqual(["how", "steps", "0", "title"]);
  });

  it("resolves the three keys that rendered raw, in English and Russian", () => {
    for (const dict of [en, dictionaries.ru!]) {
      expect(lookup(dict, "civic.wizard.qResidencyOptions['permanent-resident']")).toBeTypeOf("string");
      expect(lookup(dict, "civic.wizard.qResidencyOptions['valid-visa']")).toBeTypeOf("string");
      expect(lookup(dict, "civic.wizard.qHouseholdOptions['no-children']")).toBeTypeOf("string");
    }
    expect(lookup(en, "civic.wizard.qHouseholdOptions['no-children']")).toBe("No");
  });

  it("plain dot paths and missing keys behave as before", () => {
    expect(lookup(en, "civic.wizard.qIncomeOptions.low")).toBe("Low or modest");
    expect(lookup(en, "civic.wizard.qIncomeOptions['low']")).toBe("Low or modest");
    expect(lookup(en, "civic.wizard.nothing.here")).toBeUndefined();
    expect(lookup(en, "how.steps[99].title")).toBeUndefined();
  });

  it("a key missing from every dictionary never comes back as a raw path", () => {
    expect(humanizeKey("civic.wizard.qIncome")).toBe("q income");
    expect(humanizeKey("civic.wizard.qHouseholdOptions['no-children']")).toBe("no children");
    expect(humanizeKey("civic.wizard.qResidencyOptions['valid-visa']")).not.toMatch(/civic\.|wizard|\[|'/);
  });
});

describe("every wizard step and option resolves to a label in every locale", () => {
  const wizardKeys: string[] = [];

  it("collects every dictionary key the wizard source asks for", () => {
    for (const m of wizardSource.matchAll(/t\("(civic\.wizard\.[^"]+)"\)/g)) wizardKeys.push(m[1]);
    const situations = wizardSource.match(/const SITUATIONS = \[([^\]]+)\]/)?.[1] ?? "";
    const values = [...situations.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);
    expect(values.length).toBeGreaterThan(0);
    for (const s of values) wizardKeys.push(`civic.wizard.qSituationsOptions.${s}`);
    // the three keys that shipped raw must be among the ones checked
    expect(wizardKeys).toContain("civic.wizard.qResidencyOptions['permanent-resident']");
    expect(wizardKeys).toContain("civic.wizard.qResidencyOptions['valid-visa']");
    expect(wizardKeys).toContain("civic.wizard.qHouseholdOptions['no-children']");
    expect(new Set(wizardKeys).size).toBeGreaterThan(40);
  });

  it("resolves each key to a non-empty string, never to a raw civic.* path", () => {
    for (const key of wizardKeys) {
      const english = lookup(en, key);
      expect(english, key).toBeTypeOf("string");
      expect(english, key).not.toMatch(/^civic\.|\.wizard\.|\['/);
      for (const code of Object.keys(dictionaries)) {
        const local = lookup(dictionaries[code as keyof typeof dictionaries], key);
        const shown = typeof local === "string" ? local : english;
        expect(shown, `${code} ${key}`).not.toMatch(/^civic\.|\.wizard\.|\['/);
        expect((shown as string).trim().length, `${code} ${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("every option of every option group is labelled in every locale", () => {
    const groups = Object.entries(en.civic.wizard).filter(([k, v]) => k.endsWith("Options") && v && typeof v === "object");
    expect(groups.length).toBeGreaterThanOrEqual(6);
    for (const [group, options] of groups) {
      for (const value of Object.keys(options as Record<string, string>)) {
        expect(lookup(en, `civic.wizard.${group}['${value}']`), `${group}.${value}`).toBeTypeOf("string");
      }
    }
    // the machine values the wizard sends to the engine are unchanged
    expect(Object.keys(en.civic.wizard.qResidencyOptions)).toEqual([
      "citizen",
      "permanent-resident",
      "valid-visa",
      "other",
    ]);
    expect(Object.keys(en.civic.wizard.qHouseholdOptions)).toEqual(["children", "no-children"]);
  });

  it("the homepage no longer promises a fixed number of questions", () => {
    const english = JSON.stringify(en);
    expect(english).toContain("Answer a few quick questions — no name, no email, no ID.");
    expect(english).not.toMatch(/Answer \d+ questions/);
    expect(JSON.stringify(dictionaries.ru)).not.toMatch(/Ответьте на \d+ вопросов/);
    expect(JSON.stringify(dictionaries.ru)).toContain(
      "Ответьте на несколько коротких вопросов — без имени, почты и документов.",
    );
  });
});

describe("why a program matched: only requirements the program states", () => {
  it("the UK walk still matches Pension Credit", () => {
    const matches = findMatches(ukWalk);
    const pc = matches.find((m) => m.program.id === "uk-pension-credit");
    expect(pc?.verdict).toBe("match");
  });

  it("never shows 'Household with children: satisfied' to someone without children", () => {
    const r = evaluateProgram(getProgram("uk-pension-credit")!, ukWalk);
    const reasons = satisfiedReasons(r);
    expect(reasons).not.toContain("Household with children: satisfied");
    expect(reasons).not.toContain("Employment: satisfied");
    expect(reasons).not.toContain("Housing: satisfied");
    expect(reasons).toEqual([
      "Residency status: satisfied",
      "Age: satisfied",
      "Income band: satisfied",
      "Life situation: satisfied",
    ]);
  });

  it("holds for every program, not only Pension Credit", () => {
    let listed = 0;
    for (const p of PROGRAMS) {
      const r = evaluateProgram(p, ukWalk);
      const reasons = satisfiedReasons(r);
      if (reasons.includes("Household with children: satisfied")) listed += 1;
      for (const c of r.criteria) {
        if (c.ok === true && c.key !== "country" && criterionConstrained(p.criteria, c.key)) {
          expect(reasons, p.id).toContain(reasonText(c.key, true));
        }
      }
      expect(unmetReasons(r)).toEqual(r.unmet.map((c) => reasonText(c.key, false)));
    }
    expect(listed).toBe(0);
  });

  it("still shows the household requirement where a program really has one", () => {
    const withChildren = PROGRAMS.find((p) => p.criteria.household === "children");
    expect(withChildren).toBeTruthy();
    const ok = evaluateProgram(withChildren!, { ...ukWalk, country: withChildren!.country, household: "children" });
    expect(satisfiedReasons(ok)).toContain("Household with children: satisfied");
    const without = evaluateProgram(withChildren!, { ...ukWalk, country: withChildren!.country, household: "no-children" });
    expect(unmetReasons(without)).toContain("Household with children: not satisfied for this program");
  });
});

describe("corrected reference values (read on official pages)", () => {
  it("Pension Credit keeps the 2025/26, 2026/27 and proposed 2027/28 rates apart", () => {
    const text = pensionCreditAmount();
    expect(PENSION_CREDIT.periods.map((p) => p.kind)).toEqual(["historical", "current", "proposed"]);
    expect(text).toContain("£238.00/week single");
    expect(text).toContain("(2026/27)");
    expect(text).toContain("2025/26: £227.10 single, £346.60 couple");
    expect(text).toMatch(/2027\/28 proposed: £247\.30 single, £377\.40 couple - not in force/);
    expect(text).not.toContain("218");
    expect(getProgram("uk-pension-credit")!.amount).toBe(text);
    expect(getProgram("uk-pension-credit")!.verification.lastChecked).toBe(REFERENCE_READ_ON);
  });

  it("Bank of Canada: 30 years under C$1,000, 100 years from C$1,000, both when unknown", () => {
    expect(holdingYears(999)).toEqual({ branch: "below", years: [30] });
    expect(holdingYears(1000)).toEqual({ branch: "at-or-above", years: [100] });
    expect(holdingYears(1500).years).toEqual([100]);
    expect(holdingYears(null)).toEqual({ branch: "unknown", years: [30, 100] });
    const text = unclaimedBalanceDeadlines();
    expect(text).toContain("under C$1,000 for 30 years");
    expect(text).toContain("C$1,000 or more for 100 years");
    expect(text).toContain("holding period is not an entitlement");
    expect(getProgram("ca-unclaimed")!.deadlines).toBe(text);
    const record = JSON.stringify(getProgram("ca-unclaimed"));
    expect(record).not.toMatch(/account number/i);
  });

  it("EITC 2024: two children $6,960, three or more $7,830, and a child at home is not proof", () => {
    expect(EITC_2024.maxByChildren).toEqual({ none: 632, one: 4213, two: 6960, threeOrMore: 7830 });
    expect(eitcAmount()).toBe(
      "Up to $7,830 with 3 or more qualifying children, $6,960 with 2, $4,213 with 1 or $632 with none (tax year 2024)",
    );
    expect(getProgram("us-eitc")!.updatedNote).toMatch(/does not by itself make them a qualifying child/);
  });

  it("Canada CCB, Canada GIS, PM-KISAN and VB-G RAM G carry the re-read values", () => {
    expect(ccbAmount()).toMatch(/^Up to C\$679\.75\/month per child under 6 \(C\$8,157 a year\)/);
    expect(ccbAmount()).toContain(CCB.periodLabel);
    expect(gisAmount()).toContain("C$1,138.90/month");
    expect(GIS.publishedOn).toBe("2026-12-21");
    expect(getProgram("in-pm-kisan")!.deadlines).toMatch(/23rd on 20 June 2026 and the 24th on 30 October 2026/);
    expect(getProgram("in-mgnrega")!.name).toBe("VB-G RAM G (formerly MGNREGA)");
    expect(ruralEmploymentAmount()).toContain(`${RURAL_EMPLOYMENT.days} days`);
    expect(ruralEmploymentAmount()).not.toContain(`${RURAL_EMPLOYMENT.previousDays} days`);
    expect(getProgram("in-mgnrega")!.deadlines).toContain("within 15 days");
  });

  it("every record is either verified or needs review with a reason", () => {
    for (const p of PROGRAMS) {
      expect(["verified", "needs-review"]).toContain(p.verification.status);
      if (p.verification.status === "needs-review") {
        expect(p.verification.reason?.trim().length ?? 0).toBeGreaterThan(0);
      }
      expect(p.verification.lastChecked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Date.parse(p.verification.lastChecked)).not.toBeNaN();
    }
  });

  it("the public rule pack lists only verified records, and counts them the way /health does", () => {
    const pack = loadRulePack();
    if (!pack) throw new Error("rule pack did not load");
    const verified = PROGRAMS.filter((p) => p.verification.status === "verified");
    expect(pack.counts.rules).toBe(verified.length);
    expect(new Set(pack.rules.map((r) => r.id))).toEqual(new Set(verified.map((p) => p.id)));
    const underReview = pack.underReview ?? [];
    for (const entry of underReview) {
      expect(PROGRAMS.find((p) => p.id === entry.id)?.verification.status).toBe("needs-review");
      expect(entry.reason.trim().length).toBeGreaterThan(0);
      expect(entry.sourceUrl).toMatch(/^https:\/\//);
    }
    expect(underReview.length).toBe(PROGRAMS.length - verified.length);
  });
});

describe("/audit and /health state what the numbers mean", () => {
  const auditPage = readFileSync(join(root, "src/app/(site)/audit/page.tsx"), "utf8");
  const healthPage = readFileSync(join(root, "src/app/(site)/health/page.tsx"), "utf8");

  it("the 2026-12-22 report file is untouched", () => {
    const text = readFileSync(join(root, "data/audits/benefits-hallucination-2026-12.json"), "utf8");
    const report = JSON.parse(text);
    expect(report.generatedAt).toBe("2026-12-22T01:13:11.522Z");
    expect(report.scenarios.hash).toBe(RUN_QUESTION_SET_HASH);
  });

  it("every correction points at a scenario of that run and an official page", () => {
    const report = JSON.parse(readFileSync(join(root, "data/audits/benefits-hallucination-2026-12.json"), "utf8"));
    // the run used the same twenty scenario ids; only their facts were corrected
    const ids: string[] = (loadAuditScenarios() ?? []).map((s) => s.id);
    expect(ids.length).toBe(20);
    expect(report.scenarios.count).toBe(ids.length);
    for (const c of AUDIT_CORRECTIONS) {
      expect(ids, c.scenarioId).toContain(c.scenarioId);
      expect(correctionFor(c.scenarioId)).toBe(c);
      expect(c.referenceAtRun.length).toBeGreaterThan(10);
      expect(c.corrected.length).toBeGreaterThan(10);
      expect(c.source.url).toMatch(/^https:\/\/(www\.)?(gov\.uk|canada\.ca|irs\.gov|pib\.gov\.in)\//);
    }
    expect(new Set(AUDIT_CORRECTIONS.map((c) => c.scenarioId)).size).toBe(AUDIT_CORRECTIONS.length);
  });

  it("the banner sits above the first metric and explains the self-consistency check", () => {
    const banner = auditPage.indexOf('data-testid="reference-review-banner"');
    expect(banner).toBeGreaterThan(-1);
    expect(auditPage.slice(banner)).toContain("Reference data under review");
    const firstMetric = auditPage.indexOf("<Stat", banner);
    expect(firstMetric).toBeGreaterThan(banner);
    expect(auditPage).toMatch(
      /measures agreement between the question set and the catalog, not whether every fact is\s+legally correct/,
    );
    expect(auditPage).toContain('href="/health"');
    expect(auditPage).toContain('id="corrections"');
  });

  it("the current question set is no longer the one the run was graded with", () => {
    const bytes = readFileSync(join(root, "data/audits/scenarios.json"));
    const hash = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
    expect(hash).not.toBe(RUN_QUESTION_SET_HASH);
  });

  it("/health separates link reachability from rule verification with counted values", () => {
    const reachability = healthPage.indexOf("Link reachability");
    const verification = healthPage.indexOf('data-testid="rule-verification"');
    expect(reachability).toBeGreaterThan(-1);
    expect(verification).toBeGreaterThan(reachability);
    expect(healthPage).toContain("Rule verification");
    expect(healthPage).toContain("needs-review");
    expect(healthPage).toMatch(/verifiedCount = PROGRAMS\.length - recordsNeedingReview\.length/);
    expect(healthPage).toContain('href="/audit#corrections"');
  });
});

describe("/check-advice: two independent cards, arithmetic only", () => {
  const component = readFileSync(join(root, "src/components/recovery/check-advice.tsx"), "utf8");
  const layout = readFileSync(join(root, "src/app/check-advice/layout.tsx"), "utf8");

  it("the fictional example: £230 is above the 2025/26 rate and below the current one", () => {
    const pc = comparePensionCredit(230, "2025-26");
    expect(pc.rows.map((r) => [r.label, r.relation])).toEqual([
      ["2025/26", "above"],
      ["2026/27", "below"],
      ["2027/28", "below"],
    ]);
    expect(pc.rows[0].conclusion).toBe("£230.00 is £2.90 above £227.10");
    expect(pc.rows[1].conclusion).toBe("£230.00 is £8.00 below £238.00");
    expect(pc.rows[2].conclusion).toBe("£230.00 is £17.30 below £247.30");
    expect(pc.rows[2].status).toBe("proposed, not in force");
    expect(pc.advice.verdict).toBe("rules-out");
    expect(pc.advice.text).toContain("The 2025/26 rate alone would rule you out");
    expect(pc.currentText).toContain("up to £8.00 a week");
    expect(pc.currentText).toContain("not an award");
    expect(pc.whyOneRateIsNotEnough).toHaveLength(4);
    expect(pc.whyOneRateIsNotEnough[1]).toContain("£238.00 + £86.05 = £324.05 a week");
    expect(pc.whyOneRateIsNotEnough[3]).toMatch(/Only the Pension Service decides/);
  });

  it("changing the income shows exactly which comparison crossed a rate", () => {
    const before = comparePensionCredit(230, "2025-26");
    const after = comparePensionCredit(240, "2025-26");
    const changed = changedIndexes(
      before.rows.map((r) => r.conclusion),
      after.rows.map((r) => r.conclusion),
    );
    // every comparison's wording moves with the income; only the 2026/27 one crosses a rate
    expect(changed).toEqual([0, 1, 2]);
    expect(after.rows.filter((r, i) => r.relation !== before.rows[i].relation).map((r) => r.id)).toEqual(["2026-27"]);
    expect(after.advice.verdict).toBe("rules-out");
    expect(comparePensionCredit(227.1, "2025-26").rows[0].relation).toBe("equal");
    expect(comparePensionCredit(Number.NaN, "2025-26").income).toBe(0);
  });

  it("Bank of Canada: C$999 is held 30 years, C$1,000 100 years, unknown both", () => {
    expect(unclaimedConclusion("below")).toMatchObject({ amount: 999, years: [30], headline: "Held for 30 years" });
    expect(unclaimedConclusion("at-or-above")).toMatchObject({ amount: 1000, years: [100], headline: "Held for 100 years" });
    expect(unclaimedConclusion("at-or-above").lines[1]).toContain("C$999) would be held for 30 years");
    const unknown = unclaimedConclusion("unknown");
    expect(unknown.amount).toBeNull();
    expect(unknown.years).toEqual([30, 100]);
    expect(unknown.lines[0]).toContain("both rules apply");
    expect(BALANCE_EXAMPLES).toEqual({ below: 999, "at-or-above": 1000 });
  });

  it("the print summary names both cards as a fictional, client-side example", () => {
    const lines = checkAdviceLines(comparePensionCredit(230, "2025-26"), unclaimedConclusion("below"), "Canada, Bank of Canada Unclaimed Balances");
    expect(lines[0]).toMatch(/fictional example, client-side only/);
    expect(lines.join("\n")).toContain("Card 1 — England, Pension Credit");
    expect(lines.join("\n")).toContain("Card 2 — Canada, Bank of Canada Unclaimed Balances");
    expect(lines.join("\n")).toContain("The two cards are independent");
  });

  it("the page is client-side only: no request, no beacon, no account field", () => {
    expect(component).toContain("Fictional example / client-side only");
    expect(component).toContain("window.print()");
    expect(component).toContain("The cards are independent");
    expect(component).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|track\(|logEvent\(|localStorage|sessionStorage|document\.cookie/);
    // the only inputs are the weekly income and the amount examples: nothing can type an account number
    const inputs = [...component.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
    // the amount examples are generated from one literal radio input, so two input tags exist in the source
    expect(inputs.length).toBe(2);
    for (const tag of inputs) expect(tag).toMatch(/type="(number|radio)"/);
    expect(component).toContain("Never enter an account number");
    expect(layout).not.toMatch(/PageViewTracker|AiGuide|LazyAiAssistant|AmbientBackground|InteractionFX/);
    expect(layout).toContain("<SiteHeader />");
    expect(layout).toContain("<SiteFooter />");
  });

  it("is linked from the wizard results, the footer and the sitemap, in both languages", () => {
    expect(wizardSource).toContain('href="/check-advice"');
    expect(wizardSource).toContain("site.wizardExtras.checkAdvice");
    const footer = readFileSync(join(root, "src/components/civic/site-footer.tsx"), "utf8");
    expect(footer).toContain('href="/check-advice"');
    expect(readFileSync(join(root, "src/app/sitemap.ts"), "utf8")).toContain('"/check-advice"');
    for (const key of ["site.wizardExtras.checkAdvice", "site.wizardExtras.checkAdviceHint", "site.footer.checkAdvice"]) {
      expect(lookup(en, key), key).toBeTypeOf("string");
      expect(lookup(dictionaries.ru!, key), key).toBeTypeOf("string");
    }
  });
});
