/**
 * Data integrity: every program in the catalog must satisfy the strict
 * "No source — no result" contract — a valid https government source,
 * verification status "verified", a real (not future) check date, and
 * concrete next steps. Any record failing this schema must never ship.
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { PROGRAMS, REGIONS } from "@/lib/programs-data";

const httpsUrl = z.string().refine(
  (v) => {
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  },
  { message: "must be a valid https:// URL" }
);

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine((d) => !Number.isNaN(new Date(`${d}T00:00:00Z`).getTime()), {
    message: "must be a real calendar date",
  });

const notFuture = (d: string) =>
  new Date(`${d}T00:00:00Z`).getTime() <= Date.now() + 86_400_000;

const ProgramSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "kebab-case id"),
    region: z.enum(["US", "CA", "EU", "AU", "ME", "AS", "AF"]),
    country: z.string().min(2),
    jurisdiction: z.string().min(2),
    category: z.enum([
      "benefit",
      "compensation",
      "refund",
      "pension",
      "tax-credit",
      "healthcare",
      "housing",
      "unclaimed",
      "disaster",
    ]),
    name: z.string().min(3),
    summary: z.string().min(10),
    agency: z.string().min(3),
    sourceUrl: httpsUrl,
    applyUrl: httpsUrl,
    amount: z.string().min(2),
    deadlines: z.string().min(2),
    documents: z.array(z.string().min(2)).min(1),
    steps: z.array(z.string().min(5)).min(1),
    criteria: z
      .object({
        residency: z
          .array(z.enum(["citizen", "permanent-resident", "valid-visa", "any"]))
          .optional(),
        ageMin: z.number().int().min(0).optional(),
        ageMax: z.number().int().min(0).optional(),
        income: z.enum(["low", "any"]).optional(),
        household: z.enum(["children", "any"]).optional(),
        employment: z
          .array(z.enum(["employed", "unemployed", "retired", "student", "any"]))
          .optional(),
        situations: z
          .array(
            z.enum([
              "senior",
              "disability",
              "veteran",
              "parent",
              "newcomer",
              "disaster",
              "farmer",
            ])
          )
          .optional(),
        housing: z.enum(["renter", "any"]).optional(),
      })
      .refine(
        (c) =>
          c.ageMin === undefined || c.ageMax === undefined || c.ageMin <= c.ageMax,
        { message: "ageMin must be <= ageMax" }
      ),
    verification: z.object({
      status: z.literal("verified"),
      lastChecked: isoDate.refine(notFuture, "check date must not be in the future"),
    }),
    updatedNote: z.string().min(3),
  })
  .strict();

const validProgram = PROGRAMS[0]!;

describe("programs catalog — no source, no result", () => {
  it("every program passes the strict schema", () => {
    for (const p of PROGRAMS) {
      const res = ProgramSchema.safeParse(p);
      if (!res.success) {
        throw new Error(
          `${p.id}: ${res.error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`
        );
      }
    }
  });

  it("program ids are unique", () => {
    const ids = PROGRAMS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("a record without a verified source is REJECTED (the core promise)", () => {
    expect(
      ProgramSchema.safeParse({ ...validProgram, sourceUrl: "" }).success
    ).toBe(false);
    expect(
      ProgramSchema.safeParse({ ...validProgram, sourceUrl: "javascript:alert(1)" })
        .success
    ).toBe(false);
    expect(
      ProgramSchema.safeParse({ ...validProgram, sourceUrl: "http://insecure.example" })
        .success
    ).toBe(false);
    expect(
      ProgramSchema.safeParse({ ...validProgram, verification: undefined }).success
    ).toBe(false);
    expect(
      ProgramSchema.safeParse({
        ...validProgram,
        verification: { status: "auto-extracted", lastChecked: "2026-12-11" },
      }).success
    ).toBe(false);
    expect(
      ProgramSchema.safeParse({
        ...validProgram,
        verification: { status: "verified", lastChecked: "2099-01-01" },
      }).success
    ).toBe(false);
  });

  it("every program's country is declared in its region's country list", () => {
    for (const p of PROGRAMS) {
      const region = REGIONS.find((r) => r.code === p.region);
      expect(region, `${p.id}: region ${p.region} exists`).toBeDefined();
      expect(
        region!.countries.includes(p.country),
        `${p.id}: country "${p.country}" missing from REGIONS[${p.region}]`
      ).toBe(true);
    }
  });

  it("no program carries placeholder content", () => {
    for (const p of PROGRAMS) {
      for (const field of [
        p.name,
        p.summary,
        p.agency,
        p.amount,
        p.deadlines,
        p.updatedNote,
        ...p.steps,
        ...p.documents,
      ]) {
        expect(
          /XXX|TODO|FIXME|lorem ipsum|placeholder/i.test(field),
          `${p.id}: placeholder text in "${field.slice(0, 40)}"`
        ).toBe(false);
      }
    }
  });
});
