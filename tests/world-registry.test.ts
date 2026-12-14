/**
 * World Library integrity: 49 markets, official https sources only,
 * flag emojis that actually match the ISO country code (regression for
 * the India/Singapore → 🇦🇸 bug), sanctions policy enforcement, and
 * the derived helpers.
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  COUNTRY_BY_CODE,
  LIVE_COUNTRIES,
  matchSourcesForCountries,
  QUICK_PICKS,
  RESEARCHING_COUNTRIES,
  WORLD_COUNTRIES,
  WORLD_SOURCE_COUNT,
  WORLD_VERIFIED_USD_B,
} from "@/lib/world-registry";

/** ISO code → the flag emoji made of its two regional indicators. */
function flagFor(code: string): string {
  // The registry uses the user-facing "UK" code for the United Kingdom;
  // its flag is built from the ISO code GB.
  const iso = code === "UK" ? "GB" : code;
  return String.fromCodePoint(
    ...[...iso].map((ch) => 0x1f1e6 + (ch.charCodeAt(0) - 65))
  );
}

const httpsUrl = z.string().refine(
  (v) => {
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  },
  { message: "official https URL required" }
);

const SourceSchema = z.object({
  id: z.string().min(2),
  title: z.string().min(2),
  operator: z.string().min(2),
  url: httpsUrl,
  amount: z.string().min(1),
  type: z.enum([
    "state",
    "central-bank",
    "pension",
    "securities",
    "tax",
    "insurance",
    "deposits",
    "court",
  ]),
  access: z.enum(["online", "register", "request", "offline"]),
  minutes: z.string().min(1),
  note: z.string().min(3),
});

const CountrySchema = z
  .object({
    code: z.string().regex(/^[A-Z]{2}$/),
    name: z.string().min(2),
    flag: z.string().min(2),
    region: z.enum(["americas", "europe", "asia-pacific", "africa-me"]),
    status: z.enum(["live", "researching"]),
    total: z.string().min(1),
    totalUSDB: z.number().positive().optional(),
    summary: z.string().min(10),
    sources: z.array(SourceSchema),
  })
  .refine((c) => c.status === "researching" || c.sources.length >= 1, {
    message: "a live market must list at least one official source",
  });

const SANCTIONED = ["IR", "KP", "SY", "RU", "BY", "CU"];

describe("World Library registry", () => {
  it("every market passes the schema", () => {
    for (const c of WORLD_COUNTRIES) {
      const res = CountrySchema.safeParse(c);
      if (!res.success) {
        throw new Error(
          `${c.code}: ${res.error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`
        );
      }
    }
  });

  it("market codes are unique", () => {
    const codes = WORLD_COUNTRIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("flag emoji matches the ISO country code (🇦🇸 regression)", () => {
    for (const c of WORLD_COUNTRIES) {
      expect(
        c.flag,
        `${c.name} (${c.code}): flag ${c.flag} does not match its ISO code`
      ).toBe(flagFor(c.code));
    }
  });

  it("sanctions policy: no sanctioned jurisdiction in the registry", () => {
    const codes = WORLD_COUNTRIES.map((c) => c.code);
    for (const s of SANCTIONED) {
      expect(codes, `sanctioned code ${s} must never appear`).not.toContain(s);
    }
  });

  it("derived aggregates match the raw data", () => {
    expect(WORLD_SOURCE_COUNT).toBe(
      WORLD_COUNTRIES.reduce((sum, c) => sum + c.sources.length, 0)
    );
    expect(WORLD_VERIFIED_USD_B).toBe(
      Math.round(
        WORLD_COUNTRIES.reduce((sum, c) => sum + (c.totalUSDB ?? 0), 0)
      )
    );
    expect(WORLD_VERIFIED_USD_B).toBeGreaterThan(0);
    expect(LIVE_COUNTRIES.length + RESEARCHING_COUNTRIES.length).toBe(
      WORLD_COUNTRIES.length
    );
    expect(new Set(LIVE_COUNTRIES.map((c) => c.code)).size).toBe(
      LIVE_COUNTRIES.length
    );
  });

  it("QUICK_PICKS resolve to real markets", () => {
    for (const code of QUICK_PICKS) {
      expect(COUNTRY_BY_CODE.has(code), `quick pick ${code} is not a market`).toBe(
        true
      );
    }
  });

  it("matchSourcesForCountries: case-insensitive, deduped, unknown dropped", () => {
    const matches = matchSourcesForCountries(["us", "US", "UK", "XX"]);
    const codes = new Set(matches.map((m) => m.countryCode));
    expect([...codes].sort()).toEqual(["UK", "US"]);
    for (const m of matches) {
      expect(m.countryName.length).toBeGreaterThan(0);
      expect(m.flag.length).toBeGreaterThan(0);
    }
    const uk = COUNTRY_BY_CODE.get("UK")!;
    expect(matches.filter((m) => m.countryCode === "UK").length).toBe(
      uk.sources.length
    );
  });
});
