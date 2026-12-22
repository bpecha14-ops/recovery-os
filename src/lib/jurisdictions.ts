/**
 * Jurisdictions accepted by the embeddable widget and used by the rule-pack
 * export. Built from the data layer, never typed as a list:
 *   - every country in the verified program catalog gets its ISO 3166-1
 *     alpha-2 code (the World Library code for the same country name)
 *   - every catalog region code (US, CA, EU, AU, ME, AS, AF) is accepted too;
 *     where a region shares its code with a country (US, CA, AU, EU) the
 *     region entry is the single entry for that code
 * `normalizeJurisdictionParam()` is the single allowlist check for the
 * widget's `?jurisdiction=` parameter: anything not on the list is rejected.
 */
import { WORLD_COUNTRIES } from "./world-registry";
import { PROGRAMS } from "./programs-data";
import { REGIONS } from "./data-sources";

export type JurisdictionKind = "country" | "region";

export interface Jurisdiction {
  /** two-letter code used in URLs (`?jurisdiction=US`) */
  code: string;
  name: string;
  kind: JurisdictionKind;
  /** programs in the catalog for this jurisdiction */
  programCount: number;
}

/** Codes for catalog jurisdictions without a same-named World Library entry. */
const NAME_ALIASES: Record<string, string> = {
  // reserved ISO 3166-1 user-assigned code, as in the ?jurisdiction= parameter
  "European Union": "EU",
  Israel: "IL",
  Pakistan: "PK",
  Bangladesh: "BD",
  Thailand: "TH",
};

const WORLD_CODE_BY_NAME = new Map(WORLD_COUNTRIES.map((c) => [c.name, c.code]));

export function jurisdictionCodeFor(country: string): string | null {
  return WORLD_CODE_BY_NAME.get(country) ?? NAME_ALIASES[country] ?? null;
}

export interface JurisdictionIndex {
  list: Jurisdiction[];
  byCountry: Map<string, string | null>;
  unresolved: string[];
}

export function buildJurisdictions(): JurisdictionIndex {
  const byCountry = new Map<string, string | null>();
  const unresolved: string[] = [];
  for (const p of PROGRAMS) {
    if (byCountry.has(p.country)) continue;
    const code = jurisdictionCodeFor(p.country);
    if (!code) unresolved.push(p.country);
    byCountry.set(p.country, code);
  }
  const regionCodes = new Set<string>(REGIONS.map((r) => r.code));
  // One entry per code. A catalog region that shares its code with a country
  // (US, CA, AU, EU) already lists that country's programs, so the country
  // entry is skipped: the widget's select and /widget/[code] never repeat a
  // code, and each entry counts every program it lists.
  const programCount = (code: string) =>
    PROGRAMS.filter((p) => byCountry.get(p.country) === code || p.region === code).length;
  const list: Jurisdiction[] = [];
  for (const [name, code] of byCountry) {
    if (!code || regionCodes.has(code)) continue;
    list.push({ code, name, kind: "country", programCount: programCount(code) });
  }
  for (const r of REGIONS) {
    list.push({ code: r.code, name: r.name, kind: "region", programCount: programCount(r.code) });
  }
  list.sort((a, b) => a.name.localeCompare(b.name) || a.code.localeCompare(b.code));
  return { list, byCountry, unresolved };
}

let cached: JurisdictionIndex | null = null;

/** The jurisdiction list, computed from the data layer once per process. */
export function jurisdictions(): JurisdictionIndex {
  if (!cached) cached = buildJurisdictions();
  return cached;
}

/** Every accepted code: countries plus region codes. */
export function allowedJurisdictionCodes(): string[] {
  return jurisdictions().list.map((j) => j.code);
}

/**
 * Allowlist check for a `?jurisdiction=` value. Returns the canonical
 * upper-case code, or null when the value is missing, malformed or not
 * an accepted jurisdiction.
 */
export function normalizeJurisdictionParam(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  return jurisdictions().list.some((j) => j.code === code) ? code : null;
}

export function jurisdictionByCode(code: string): Jurisdiction | null {
  return jurisdictions().list.find((j) => j.code === code) ?? null;
}
