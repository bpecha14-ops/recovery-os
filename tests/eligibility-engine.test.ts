/**
 * Deterministic eligibility engine: boundary values for every numeric
// criterion, null/skipped answer semantics, unknown countries, category
 * filters, verdict ordering — the exact behaviours the wizard UI and
 * /method promise.
 */
import { describe, expect, it } from "vitest";
import {
  emptyProfile,
  evaluateProgram,
  findMatches,
  type Profile,
} from "@/lib/eligibility-engine";
import { PROGRAMS, type Program } from "@/lib/programs-data";

function makeProgram(overrides: Partial<Program> = {}): Program {
  const base = PROGRAMS[0]!;
  return {
    ...base,
    id: "test-program",
    criteria: {},
    ...overrides,
  };
}

const baseProfile: Profile = {
  region: "US",
  country: "United States",
  categories: [],
  age: 40,
  residency: "citizen",
  income: "medium",
  household: "no-children",
  employment: "employed",
  situations: [],
  housing: "other",
};

describe("age boundaries are inclusive", () => {
  const senior = makeProgram({ criteria: { ageMin: 65 } });
  const minor = makeProgram({ criteria: { ageMax: 18 } });

  it("ageMin: 64 fails, 65 passes", () => {
    expect(evaluateProgram(senior, { ...baseProfile, age: 64 }).criteria.find((c) => c.key === "age")!.ok).toBe(false);
    expect(evaluateProgram(senior, { ...baseProfile, age: 65 }).criteria.find((c) => c.key === "age")!.ok).toBe(true);
    expect(evaluateProgram(senior, { ...baseProfile, age: 66 }).criteria.find((c) => c.key === "age")!.ok).toBe(true);
  });

  it("ageMax: 18 passes, 19 fails", () => {
    expect(evaluateProgram(minor, { ...baseProfile, age: 18 }).criteria.find((c) => c.key === "age")!.ok).toBe(true);
    expect(evaluateProgram(minor, { ...baseProfile, age: 19 }).criteria.find((c) => c.key === "age")!.ok).toBe(false);
  });

  it("skipped age (null) → unknown, not a failure", () => {
    expect(evaluateProgram(senior, { ...baseProfile, age: null }).criteria.find((c) => c.key === "age")!.ok).toBeNull();
  });
});

describe("income band semantics", () => {
  const meansTested = makeProgram({ criteria: { income: "low" } });

  it("'low' passes, other concrete answers fail, skipped is unknown", () => {
    expect(evaluateProgram(meansTested, { ...baseProfile, income: "low" }).criteria.find((c) => c.key === "income")!.ok).toBe(true);
    expect(evaluateProgram(meansTested, { ...baseProfile, income: "medium" }).criteria.find((c) => c.key === "income")!.ok).toBe(false);
    expect(evaluateProgram(meansTested, { ...baseProfile, income: "high" }).criteria.find((c) => c.key === "income")!.ok).toBe(false);
    expect(evaluateProgram(meansTested, { ...baseProfile, income: null }).criteria.find((c) => c.key === "income")!.ok).toBeNull();
    expect(evaluateProgram(meansTested, { ...baseProfile, income: "unsure" }).criteria.find((c) => c.key === "income")!.ok).toBeNull();
  });
});

describe("verdicts", () => {
  it("no unmet criteria → match (unknowns are shown as 'needs confirmation')", () => {
    const p = makeProgram({ criteria: { income: "low" } });
    const r = evaluateProgram(p, { ...baseProfile, income: null, residency: null });
    expect(r.unmet).toHaveLength(0);
    expect(r.verdict).toBe("match");
  });

  it("exactly one unmet (≤2 unknowns) → near-miss", () => {
    const p = makeProgram({ criteria: { income: "low", residency: ["citizen"] } });
    const r = evaluateProgram(p, {
      ...baseProfile,
      income: "high",
      residency: "citizen", // satisfied — only income is unmet
    });
    expect(r.unmet).toHaveLength(1);
    expect(r.verdict).toBe("near-miss");
  });

  it("two unmet → no", () => {
    const p = makeProgram({
      criteria: { income: "low", residency: ["citizen"], household: "children" },
    });
    const r = evaluateProgram(p, {
      ...baseProfile,
      income: "high",
      residency: "valid-visa",
      household: "no-children",
    });
    expect(r.verdict).toBe("no");
  });

  it("one unmet but three unknowns → no (near-miss requires ≤2 unknowns)", () => {
    const p = makeProgram({
      criteria: { income: "low", residency: ["citizen"], employment: ["retired"], situations: ["senior"] },
    });
    const r = evaluateProgram(p, {
      ...baseProfile,
      income: "high",
      residency: null,
      employment: null,
      situations: [],
    });
    expect(r.unmet).toHaveLength(1);
    expect(r.unknowns.length).toBeGreaterThanOrEqual(3);
    expect(r.verdict).toBe("no");
  });
});

describe("findMatches — shortlist rules", () => {
  it("empty profile (no country) → no results", () => {
    expect(findMatches(emptyProfile)).toEqual([]);
  });

  it("unknown country → no results", () => {
    expect(findMatches({ ...baseProfile, country: "Atlantis" })).toEqual([]);
  });

  it("category filter narrows the shortlist", () => {
    const profile = { ...baseProfile, categories: ["pension" as const] };
    const matches = findMatches(profile);
    expect(matches.length).toBeGreaterThan(0);
    for (const m of matches) {
      expect(m.program.category).toBe("pension");
    }
  });

  it("matches are sorted: match before near-miss", () => {
    const profile = { ...baseProfile, categories: ["benefit" as const] };
    const matches = findMatches(profile);
    const ranks = matches.map((m) =>
      m.verdict === "match" ? 0 : m.verdict === "near-miss" ? 1 : 2
    );
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });

  it("every surfaced program is verified with a source (catalog guarantee)", () => {
    for (const m of findMatches(baseProfile)) {
      expect(m.program.verification.status).toBe("verified");
      expect(m.program.sourceUrl.startsWith("https://")).toBe(true);
    }
  });

  it("multi-select situations use OR semantics", () => {
    const p = makeProgram({ criteria: { situations: ["senior", "disability"] } });
    expect(
      evaluateProgram(p, { ...baseProfile, situations: ["senior"] }).criteria.find((c) => c.key === "situation")!.ok
    ).toBe(true);
    expect(
      evaluateProgram(p, { ...baseProfile, situations: ["veteran"] }).criteria.find((c) => c.key === "situation")!.ok
    ).toBe(false);
    expect(
      evaluateProgram(p, { ...baseProfile, situations: [] }).criteria.find((c) => c.key === "situation")!.ok
    ).toBeNull();
  });
});
