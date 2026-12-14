/**
 * Count integrity: every number shown to visitors must come from the
 * data layer. The slim PROGRAM_COUNTS snapshot (kept out of the client
 * bundle) is enforced to be identical to the live data, and every
 * hard-coded count phrase in shipped copy is enforced against the data.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROGRAMS } from "@/lib/programs-data";
import {
  DATA_SOURCES,
  PROGRAM_COUNTS,
  REGIONS,
} from "@/lib/data-sources";
import { PROGRAM_TOTAL, COUNTRY_TOTAL, MARKET_TOTAL } from "@/lib/counts";
import {
  WORLD_COUNTRIES,
  WORLD_SOURCE_COUNT,
} from "@/lib/world-registry";

const root = join(process.cwd());

function read(...parts: string[]): string {
  return readFileSync(join(root, ...parts), "utf8");
}

describe("live counts computed from the data layer", () => {
  it("PROGRAM_TOTAL / COUNTRY_TOTAL match the catalog", () => {
    expect(PROGRAM_TOTAL).toBe(PROGRAMS.length);
    expect(PROGRAM_TOTAL).toBeGreaterThan(40);
    expect(COUNTRY_TOTAL).toBe(
      new Set(PROGRAMS.map((p) => p.country)).size
    );
  });

  it("MARKET_TOTAL matches the World Library", () => {
    expect(MARKET_TOTAL).toBe(WORLD_COUNTRIES.length);
  });

  it("the slim PROGRAM_COUNTS snapshot equals the live data (no drift)", () => {
    const byRegion: Record<string, number> = {};
    const byCountry: Record<string, number> = {};
    for (const p of PROGRAMS) {
      byRegion[p.region] = (byRegion[p.region] ?? 0) + 1;
      byCountry[p.country] = (byCountry[p.country] ?? 0) + 1;
    }
    expect(PROGRAM_COUNTS.total).toBe(PROGRAMS.length);
    expect(PROGRAM_COUNTS.byRegion).toEqual(byRegion);
    expect(PROGRAM_COUNTS.byCountry).toEqual(byCountry);
  });

  it("REGIONS declare every catalog country exactly once across regions", () => {
    const all = REGIONS.flatMap((r) => r.countries);
    expect(new Set(all).size).toBe(all.length); // no double-listing
    const catalogCountries = new Set(PROGRAMS.map((p) => p.country));
    for (const c of catalogCountries) {
      expect(all, `catalog country "${c}" must appear in REGIONS`).toContain(c);
    }
  });

  it("DATA_SOURCES registry is non-empty and live sources exist", () => {
    expect(DATA_SOURCES.length).toBeGreaterThan(20);
    expect(DATA_SOURCES.filter((s) => s.status === "live").length).toBeGreaterThan(
      20
    );
  });
});

describe("shipped copy carries no stale counts", () => {
  // Files whose visible text mentions counts; every "N countries /
  // programs / markets" must match the data layer exactly.
  const COPY_FILES = [
    "README.md",
    "public/llms.txt",
    "public/llms-full.txt",
    ...sections(),
  ];

  function sections(): string[] {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { readdirSync } = require("node:fs") as typeof import("node:fs");
    return readdirSync(join(root, "src/lib/i18n/dictionaries/sections")).map(
      (f) => `src/lib/i18n/dictionaries/sections/${f}`
    );
  }

  /** Strip sentences whose "N countries" is scoped to a sub-category
   *  (e.g. "11 pension programs across 10 countries") — those numbers
   *  are verified by their own dedicated test below. */
  function textWithoutScopedClaims(file: string): string {
    return read(file).replace(
      /\d+ pension programs across \d+ countries, \d+ housing programs, and \d+ others/,
      ""
    );
  }

  it("every 'N countries' phrase equals the real catalog country count", () => {
    for (const file of COPY_FILES) {
      const text = textWithoutScopedClaims(file);
      const matches = [...text.matchAll(/(\d+)\s+countries/gi)];
      for (const m of matches) {
        expect(
          Number(m[1]),
          `${file}: stale "N countries" (expected ${COUNTRY_TOTAL}) — "${m[0]}"`
        ).toBe(COUNTRY_TOTAL);
      }
    }
  });

  it("every 'N markets' phrase equals the World Library size", () => {
    for (const file of COPY_FILES) {
      const text = read(file);
      for (const m of text.matchAll(/(\d+)\s+markets/gi)) {
        expect(
          Number(m[1]),
          `${file}: stale "N markets" (expected ${MARKET_TOTAL}) — "${m[0]}"`
        ).toBe(MARKET_TOTAL);
      }
    }
  });

  it("every 'N programs' phrase equals the catalog size", () => {
    for (const file of COPY_FILES) {
      const text = read(file);
      for (const m of text.matchAll(/(\d+)\s+(verified\s+)?programs/gi)) {
        expect(
          Number(m[1]),
          `${file}: stale "N programs" (expected ${PROGRAM_TOTAL}) — "${m[0]}"`
        ).toBe(PROGRAM_TOTAL);
      }
    }
  });

  it("every 'N official sources' claim is exactly the real source count", () => {
    for (const file of COPY_FILES) {
      const text = read(file);
      for (const m of text.matchAll(/(\d+)\+?\s+official\s+(registry\s+)?sources/gi)) {
        expect(
          Number(m[1]),
          `${file}: stale "N official sources" (expected ${WORLD_SOURCE_COUNT}) — "${m[0]}"`
        ).toBe(WORLD_SOURCE_COUNT);
      }
    }
  });

  it("llms.txt coverage line matches all three live numbers", () => {
    const text = read("public/llms.txt");
    const m = text.match(
      /Coverage: (\d+) verified programs, (\d+) countries, (\d+) official sources/
    );
    expect(m, "llms.txt coverage line not found").not.toBeNull();
    expect(Number(m![1])).toBe(PROGRAM_TOTAL);
    expect(Number(m![2])).toBe(COUNTRY_TOTAL);
    expect(Number(m![3])).toBe(WORLD_SOURCE_COUNT);
  });

  it("llms-full.txt pension/housing sentence matches the category math", () => {
    const text = read("public/llms-full.txt");
    const m = text.match(
      /(\d+) pension programs across (\d+) countries, (\d+) housing programs, and (\d+) others/
    );
    expect(m, "llms-full.txt pension sentence not found (or drifted)").not.toBeNull();
    const pension = PROGRAMS.filter((p) => p.category === "pension");
    const housing = PROGRAMS.filter((p) => p.category === "housing");
    expect(Number(m![1])).toBe(pension.length);
    expect(Number(m![2])).toBe(new Set(pension.map((p) => p.country)).size);
    expect(Number(m![3])).toBe(housing.length);
    expect(Number(m![4])).toBe(
      PROGRAMS.length - pension.length - housing.length
    );
  });
});
