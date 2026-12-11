import { NextRequest, NextResponse } from "next/server";
import { PROGRAMS } from "@/lib/programs-data";
import { DOMAIN_BY_CATEGORY, packageForProgram } from "@/lib/rights-packages";
import { logEvent } from "@/lib/analytics";

/**
 * Public Directory Index — the lightweight open-data CSV: program names,
 * country, domain, category, agency, a short summary and the official
 * links (source + apply). Free for transparency under CC BY 4.0.
 * The commercial engine (full eligibility rules, steps, documents,
 * amounts, bulk IEEPA matching, webhooks) is available via API keys —
 * see /business. No key required for this directory; fair-use limits
 * apply.
 */

function csvEscape(value: string | number | null): string {
  const s = value === null ? "" : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const HEADERS = [
  "package_id",
  "country",
  "domain",
  "program_id",
  "title",
  "category",
  "agency",
  "summary",
  "source_url",
  "apply_url",
];

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const country = searchParams.get("country");

  const rows = PROGRAMS.filter((p) => !country || p.country === country).map(
    (p) => {
      const pkg = packageForProgram(p);
      return [
        pkg?.package_id ?? "",
        p.country,
        DOMAIN_BY_CATEGORY[p.category],
        p.id,
        p.name,
        p.category,
        p.agency,
        p.summary,
        p.sourceUrl,
        p.applyUrl,
      ]
        .map(csvEscape)
        .join(",");
    },
  );

  const csv = [HEADERS.join(","), ...rows].join("\n");

  // Aggregate download counter (no IP storage — see logEvent).
  void logEvent(req, {
    kind: "event",
    name: "csv_download",
    meta: {
      country: country || "all",
      rows: rows.length,
    },
  });

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="civicclaim-directory-index.csv"',
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
