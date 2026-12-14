/**
 * The in-browser scan engine: CSV/TSV parsing (BOM, quotes, US/ISO
 * dates, money formats), the deterministic settlement/IEEPA/drawback
 * matching, the verified $120,000 → $123,044 IEEPA math, and the row
 * cap.
 */
import { describe, expect, it } from "vitest";
import {
  matchSettlements,
  parsePurchases,
  runScan,
  SAMPLE_CSV,
} from "@/lib/scan-engine";

const NOW = new Date("2026-12-11T00:00:00Z");

describe("parsePurchases", () => {
  it("parses the shipped sample fully: 14 usable rows, 0 skipped", () => {
    const { rows, skipped } = parsePurchases(SAMPLE_CSV);
    expect(rows).toHaveLength(14);
    expect(skipped).toBe(0);
    expect(rows[0]).toEqual({
      date: "2015-04-18",
      description: "Whole pork shoulder picnic case x40 — Sysco",
      amount: 2380,
    });
  });

  it("strips a UTF-8 BOM so header sniffing still works", () => {
    const withBom = "\uFEFF" + SAMPLE_CSV;
    expect(parsePurchases(withBom).rows).toHaveLength(14);
  });

  it("honors quoted cells containing commas", () => {
    const csv = 'Date,Description,Amount\n2021-03-15,"Widget, deluxe (qty 2)","1,234.56"';
    const { rows } = parsePurchases(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.amount).toBeCloseTo(1234.56);
    expect(rows[0]!.description).toBe("Widget, deluxe (qty 2)");
  });

  it("parses US m/d/yyyy and ISO dates, skips garbage", () => {
    const csv = [
      "Date,Description,Amount",
      "03/15/2021,US style,10.00",
      "2021-03-16,ISO style,10.00",
      "not-a-date,Bad date,10.00",
      "2021-03-18,No amount,zero",
    ].join("\n");
    const { rows, skipped } = parsePurchases(csv);
    expect(rows.map((r) => r.date)).toEqual(["2021-03-15", "2021-03-16"]);
    expect(skipped).toBe(2);
  });

  it("accepts parenthesized negatives as absolute amounts", () => {
    const csv = "Date,Description,Amount\n2021-03-15,Refund reversal,(500.25)";
    expect(parsePurchases(csv).rows[0]!.amount).toBeCloseTo(500.25);
  });

  it("caps usable rows at 5000 and counts overflows as skipped", () => {
    const lines = ["Date,Description,Amount"];
    for (let i = 0; i < 6000; i++)
      lines.push(`2021-0${(i % 9) + 1}-01,Row ${i},10.00`);
    const { rows, skipped } = parsePurchases(lines.join("\n"));
    expect(rows).toHaveLength(5000);
    expect(skipped).toBe(1000);
  });

  it("detects TSV by tab dominance", () => {
    const tsv = "Date\tDescription\tAmount\n2021-03-15\tTab row\t42.00";
    const { rows } = parsePurchases(tsv);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.amount).toBe(42);
  });
});

describe("runScan on the shipped sample (fixed clock)", () => {
  const scan = runScan(SAMPLE_CSV, NOW);

  it("parses all 14 rows and produces matches", () => {
    expect(scan.rowsParsed).toBe(14);
    expect(scan.usableRows).toBe(14);
    expect(scan.matches.length).toBeGreaterThan(3);
    const ids = scan.matches.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("IEEPA channel: principal is exactly the two 2025 tariff rows", () => {
    const ieepa = scan.matches.find((m) => m.id === "ieepa-refunds");
    expect(ieepa).toBeDefined();
    expect(ieepa!.matched).toHaveLength(2);
    expect(ieepa!.matchedTotal).toBe(47200);
    expect(ieepa!.estimateLow).toBe(47200);
    expect(ieepa!.estimateHigh).toBeGreaterThan(47200);
  });

  it("non-tariff customs rows route to drawback (never double-counted as IEEPA)", () => {
    const drawback = scan.matches.find((m) => m.id === "drawback-review");
    expect(drawback).toBeDefined();
    expect(drawback!.matched.every((r) => !/tariff|ieepa/i.test(r.description))).toBe(
      true
    );
  });

  it("past-deadline settlements land in missed totals, not open totals", () => {
    expect(scan.missedTotalHigh).toBeGreaterThan(0);
    const closed = scan.matches.filter((m) => m.status === "closed");
    expect(closed.length).toBeGreaterThan(0);
    for (const m of closed) {
      expect(m.claimDeadline!.localeCompare("2026-12-11")).toBeLessThan(0);
    }
  });

  it("sorting is by status urgency first (closing-soon before open before closed)", () => {
    const order = { "closing-soon": 0, open: 1, verify: 2, closed: 3 } as const;
    const ranks = scan.matches.map((m) => order[m.status]);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });
});

describe("the verified $120,000 → $123,044 IEEPA recovery", () => {
  it("4.7%/yr simple interest from 2026-05-28 to 2026-12-11", () => {
    const csv = "Date,Description,Amount\n2026-05-28,IEEPA tariff — China entry,120000.00";
    const scan = runScan(csv, NOW);
    const ieepa = scan.matches.find((m) => m.id === "ieepa-refunds");
    expect(ieepa).toBeDefined();
    expect(ieepa!.estimateLow).toBe(120000);
    expect(Math.round(ieepa!.estimateHigh)).toBe(123044);
    expect(scan.ieepaLow).toBe(120000);
    expect(Math.round(scan.ieepaHigh)).toBe(123044);
  });

  it("pre-2025 tariff rows are NOT IEEPA candidates (window starts 2025)", () => {
    const csv = "Date,Description,Amount\n2024-12-31,IEEPA tariff — old entry,1000.00";
    const matches = matchSettlements(parsePurchases(csv).rows, NOW);
    expect(matches.find((m) => m.id === "ieepa-refunds")).toBeUndefined();
  });
});
