import { readAuditFile, latestAuditFileName } from "@/lib/audit-loader";

/**
 * GET /audit/report.json — the newest committed audit report as a
 * downloadable file. 404 until a live run has produced one; nothing is
 * synthesized in the meantime.
 */
export const dynamic = "force-static";

export function GET(): Response {
  const fileName = latestAuditFileName();
  const text = fileName ? readAuditFile(fileName) : null;
  if (!fileName || text === null) {
    return new Response(JSON.stringify({ status: "pending", detail: "No live cross-model run has produced a report yet." }) + "\n", {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
  return new Response(text, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
