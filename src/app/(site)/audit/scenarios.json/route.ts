import { AUDIT_SCENARIOS_FILE } from "@/lib/audit-report";
import { readAuditFile } from "@/lib/audit-loader";

/**
 * GET /audit/scenarios.json — the ground-truth questions as a downloadable
 * file, served from data/audits/scenarios.json at build time.
 */
export const dynamic = "force-static";

export function GET(): Response {
  const text = readAuditFile(AUDIT_SCENARIOS_FILE);
  if (text === null) return new Response("scenarios.json not found\n", { status: 404 });
  return new Response(text, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="scenarios.json"',
      "Cache-Control": "public, max-age=3600",
    },
  });
}
