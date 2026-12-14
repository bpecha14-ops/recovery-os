/**
 * Deterministic recovery data: settlement fund definitions and the
 * status/date helpers the scanner and settlements browser rely on.
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  claimStatus,
  fmtUSD,
  IEEPA_INFO,
  SETTLEMENTS,
} from "@/lib/recovery-data";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => !Number.isNaN(new Date(`${d}T00:00:00Z`).getTime()));

const httpsUrl = z.string().refine(
  (v) => {
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  },
  { message: "https URL required" }
);

const SettlementSchema = z.object({
  id: z.string().min(2),
  name: z.string().min(3),
  caseRef: z.string().min(3),
  fundSize: z.string().min(1),
  category: z.enum(["antitrust", "tariff", "logistics", "other"]),
  eligibleNote: z.string().min(10),
  windowStart: isoDate,
  windowEnd: isoDate,
  claimDeadline: isoDate.nullable(),
  keywords: z.array(z.string().min(2)).min(1),
  estimateRate: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
  adminName: z.string().min(2),
  adminUrl: httpsUrl,
  summary: z.string().min(10),
  evidenceNote: z.string().min(5),
  verifyNote: z.string().optional(),
});

describe("settlement fund definitions", () => {
  it("every settlement passes the schema (windows ordered, rates sane)", () => {
    for (const s of SETTLEMENTS) {
      const res = SettlementSchema.safeParse(s);
      if (!res.success) {
        throw new Error(
          `${s.id}: ${res.error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`
        );
      }
      expect(
        s.windowStart <= s.windowEnd,
        `${s.id}: window start after end`
      ).toBe(true);
      expect(
        s.estimateRate[0] <= s.estimateRate[1],
        `${s.id}: estimate low > high`
      ).toBe(true);
    }
  });

  it("settlement ids are unique", () => {
    const ids = SETTLEMENTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("IEEPA contract is pinned", () => {
    expect(IEEPA_INFO.totalRefunds).toBe("$166B");
    expect(IEEPA_INFO.defaultInterestRate).toBe(4.7);
    expect(IEEPA_INFO.case).toContain("Learning Resources");
  });
});

describe("claimStatus — deterministic at a fixed date", () => {
  const now = new Date("2026-12-01T10:00:00Z");

  it("null deadline → verify with administrator", () => {
    expect(claimStatus(null, now)).toBe("verify");
  });

  it("future deadline far away → open", () => {
    expect(claimStatus("2027-06-30", now)).toBe("open");
  });

  it("deadline within 14 days → closing-soon (inclusive at 14)", () => {
    expect(claimStatus("2026-12-05", now)).toBe("closing-soon");
    expect(claimStatus("2026-12-14", now)).toBe("closing-soon");
    expect(claimStatus("2026-12-15", now)).toBe("open");
  });

  it("past deadline → closed", () => {
    expect(claimStatus("2026-11-30", now)).toBe("closed");
    expect(claimStatus("2024-12-31", now)).toBe("closed");
  });
});

describe("fmtUSD", () => {
  it("formats thousands without cents", () => {
    expect(fmtUSD(123044)).toBe("$123,044");
  });

  it("formats small amounts with cents", () => {
    expect(fmtUSD(12.5)).toBe("$12.50");
  });

  it("handles zero", () => {
    expect(fmtUSD(0)).toBe("$0.00");
  });
});
