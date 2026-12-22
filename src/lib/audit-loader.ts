/**
 * Reads the audit files for /audit and its download routes. Server-only:
 * reads JSON from data/audits at build time. A missing or unreadable file
 * yields null and the page shows its pending state rather than numbers.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  AUDIT_DIR,
  AUDIT_SCENARIOS_FILE,
  type AuditReport,
  type AuditScenario,
  isAuditReport,
  latestReportName,
} from "./audit-report";

export function loadAuditScenarios(): AuditScenario[] | null {
  const file = join(process.cwd(), AUDIT_DIR, AUDIT_SCENARIOS_FILE);
  if (!existsSync(file)) return null;
  try {
    const doc = JSON.parse(readFileSync(file, "utf8")) as { scenarios?: AuditScenario[] };
    return Array.isArray(doc.scenarios) && doc.scenarios.length ? doc.scenarios : null;
  } catch {
    return null;
  }
}

/** The newest committed report, or null when no live run has produced one. */
export function loadLatestAudit(): { report: AuditReport; fileName: string } | null {
  const dir = join(process.cwd(), AUDIT_DIR);
  if (!existsSync(dir)) return null;
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return null;
  }
  const fileName = latestReportName(names);
  if (!fileName) return null;
  const text = readAuditFile(fileName);
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return isAuditReport(parsed) ? { report: parsed, fileName } : null;
  } catch {
    return null;
  }
}

/** File name of the newest report, or null when no run has produced one. */
export function latestAuditFileName(): string | null {
  const dir = join(process.cwd(), AUDIT_DIR);
  if (!existsSync(dir)) return null;
  try {
    return latestReportName(readdirSync(dir));
  } catch {
    return null;
  }
}

/** Raw text of a file inside data/audits; only plain file names are accepted. */
export function readAuditFile(fileName: string): string | null {
  if (!/^[a-z0-9][a-z0-9.-]*\.json$/.test(fileName)) return null;
  const file = join(process.cwd(), AUDIT_DIR, fileName);
  if (!existsSync(file)) return null;
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
}
