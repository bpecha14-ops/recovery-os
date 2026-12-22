/**
 * Rule pack integrity: the committed open export (CC BY 4.0) and its JSON
 * Schema must be exactly what the live data layer produces. "No source, no
 * result" is enforced structurally: every rule carries an https official
 * source, a check date, status "verified" and a concrete next step, and the
 * export is validated against its own schema with a dependency-free validator.
 */
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROGRAMS } from "@/lib/programs-data";
import { allowedJurisdictionCodes, jurisdictionCodeFor, jurisdictions } from "@/lib/jurisdictions";
import { programHref } from "@/lib/rights-packages";
import { validateSchema } from "./lib/json-schema-lite";

const root = join(process.cwd());
const SCHEMA_FILE = "public/schemas/civicclaim-rules.v1.schema.json";
const DATA_FILE = "public/data/civicclaim-rules.v1.json";

const readJson = (file: string): unknown => JSON.parse(readFileSync(join(root, file), "utf8"));
const schema = readJson(SCHEMA_FILE);
const pack: any = readJson(DATA_FILE);
const byId = new Map(PROGRAMS.map((p) => [p.id, p]));

function quoteText(p: (typeof PROGRAMS)[number]): string {
  return `${p.amount}${/[.!?:]$/.test(p.amount) ? " " : ". "}${p.deadlines}`;
}

describe("rule pack is fresh and schema-valid", () => {
  it("committed export equals what the data layer produces today", () => {
    const out = execFileSync(process.execPath, ["--no-warnings", "scripts/export-rules.mjs", "--check"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(out).toMatch(/fresh\s+public\/data\/civicclaim-rules\.v1\.json/);
    expect(out).toMatch(/fresh\s+public\/schemas\/civicclaim-rules\.v1\.schema\.json/);
  });

  it("the pack validates against its own JSON Schema (2020-12)", () => {
    expect(schema).toMatchObject({ $schema: "https://json-schema.org/draft/2020-12/schema" });
    expect(validateSchema(schema as any, pack)).toEqual([]);
  });

  it("the validator has teeth: a rule without a usable source is rejected", () => {
    const noSource = structuredClone(pack);
    noSource.rules[0].sourceUrl = "";
    const noDate = structuredClone(pack);
    delete noDate.rules[0].checkedAt;
    const pending = structuredClone(pack);
    pending.rules[0].status = "pending";
    const extra = structuredClone(pack);
    extra.rules[0].invented = true;
    const noStep = structuredClone(pack);
    noStep.rules[0].nextStep.action = "Call";
    for (const bad of [noSource, noDate, pending, extra, noStep]) {
      expect(validateSchema(schema as any, bad).length, "must report violations").toBeGreaterThan(0);
    }
  });

  it("schema identity: canonical $id, CC BY 4.0 license, no additional properties", () => {
    expect((schema as any).$id).toBe("https://civicclaim.tech/schemas/civicclaim-rules.v1.schema.json");
    expect((schema as any).properties.license.const).toBe("CC-BY-4.0");
    expect((schema as any).properties.licenseUrl.const).toBe("https://creativecommons.org/licenses/by/4.0/");
    expect((schema as any).properties.rules.items.$ref).toBe("#/$defs/rule");
    expect((schema as any).$defs.rule.additionalProperties).toBe(false);
    expect((schema as any).$defs.rule.properties.status.const).toBe("verified");
  });
});

describe("rule pack counts and hash come from the data layer", () => {
  it("counts match the catalog, the jurisdiction index and the regions", () => {
    expect(pack.counts.rules).toBe(PROGRAMS.length);
    // the pack counts distinct country/EU codes: one per catalog country
    expect(pack.counts.jurisdictions).toBe(new Set(pack.rules.map((r: any) => r.jurisdiction.code)).size);
    expect(pack.counts.jurisdictions).toBe(jurisdictions().byCountry.size - jurisdictions().unresolved.length);
    expect(pack.counts.regions).toBe(new Set(PROGRAMS.map((p) => p.region)).size);
    expect(pack.rules).toHaveLength(PROGRAMS.length);
  });

  it("dataHash is the SHA-256 of the serialized rules array", () => {
    const hash = `sha256:${createHash("sha256").update(JSON.stringify(pack.rules)).digest("hex")}`;
    expect(pack.dataHash).toBe(hash);
  });

  it("every rule is the mirror of one catalog record, sorted by id", () => {
    expect(pack.license).toBe("CC-BY-4.0");
    expect(pack.$schema).toBe("/schemas/civicclaim-rules.v1.schema.json");
    const ids: string[] = pack.rules.map((r: any) => r.id);
    expect(ids).toEqual([...new Set(ids)].sort((a, b) => a.localeCompare(b)));
    expect(new Set(ids)).toEqual(new Set(PROGRAMS.map((p) => p.id)));
    for (const rule of pack.rules) {
      const p = byId.get(rule.id);
      if (!p) throw new Error(`rule ${rule.id} has no catalog record`);
      expect(rule.jurisdiction).toEqual({ code: jurisdictionCodeFor(p.country), name: p.country, region: p.region });
      expect(rule.title).toBe(p.name);
      expect(rule.agency).toBe(p.agency);
      expect(rule.summary).toBe(p.summary);
      expect(rule.category).toBe(p.category);
      expect(rule.sourceUrl).toBe(p.sourceUrl);
      expect(rule.applyUrl).toBe(p.applyUrl);
      expect(rule.amount).toBe(p.amount);
      expect(rule.deadlines).toBe(p.deadlines);
      expect(rule.checkedAt).toBe(p.verification.lastChecked);
      expect(rule.status).toBe("verified");
      expect(rule.steps).toEqual(p.steps);
      expect(rule.documents).toEqual(p.documents ?? []);
      expect(rule.eligibility).toEqual(p.criteria ?? {});
      expect(rule.path, `path of ${p.id} must be the program page URL`).toBe(programHref(p));
      expect(rule.nextStep).toEqual({ action: p.steps.find((s) => s.trim().length >= 10), url: p.applyUrl });
      // the quote is the record's verified fact statement, never a fabricated verbatim excerpt
      expect(rule.officialQuote).toMatchObject({ text: quoteText(p), verbatim: false, basis: "verified-data-record" });
      expect(rule.officialQuote.text.length).toBeGreaterThanOrEqual(20);
    }
  });

  it("no source, no result: every rule could not be published without its proof", () => {
    const today = new Date().toISOString().slice(0, 10);
    for (const rule of pack.rules) {
      expect(rule.sourceUrl).toMatch(/^https:\/\//);
      expect(rule.applyUrl).toMatch(/^https:\/\//);
      expect(rule.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(rule.checkedAt <= today).toBe(true);
      expect(rule.nextStep.action.length).toBeGreaterThanOrEqual(10);
      expect(rule.nextStep.url).toBe(rule.applyUrl);
      expect(rule.steps.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("the widget's named jurisdictions are all present in the pack", () => {
    const codes = new Set<string>(pack.rules.map((r: any) => r.jurisdiction.code));
    for (const code of ["US", "CA", "AU", "EU", "IN", "SG"]) {
      expect(codes.has(code), `code ${code} missing from the rule pack`).toBe(true);
    }
    for (const code of codes) {
      expect(allowedJurisdictionCodes()).toContain(code);
    }
  });
});
