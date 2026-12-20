/**
 * Reads the committed source-health snapshot for /health. Server-only:
 * reads the JSON file at build time. When the file is missing or unreadable
 * the page shows a pending state rather than invented numbers.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { HealthSnapshot } from "./source-health";

export const SNAPSHOT_PATH = "data/source-health.json";

/** Returns the committed snapshot, or null when no run has been recorded. */
export function loadSourceHealth(): HealthSnapshot | null {
  const file = join(process.cwd(), SNAPSHOT_PATH);
  if (!existsSync(file)) return null;
  try {
    const snap = JSON.parse(readFileSync(file, "utf8")) as HealthSnapshot;
    if (!snap?.entries?.length || !snap.summary || !snap.generatedAt) return null;
    return snap;
  } catch {
    return null;
  }
}
