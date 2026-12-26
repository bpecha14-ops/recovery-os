#!/usr/bin/env node
// Copies the browser walk's result into download/ as JSON plus a short
// Markdown table, so the evidence travels with the other deliverables.
// Usage: node scripts/ui_walk_report.mjs
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const SRC = "/tmp/cc-work/ui-walk-result.json";
const OUT_JSON = "/home/z/my-project/download/ui_walk_2026-12-26_result.json";
const OUT_MD = "/home/z/my-project/download/ui_walk_2026-12-26_result.md";

mkdirSync("/home/z/my-project/download", { recursive: true });
copyFileSync(SRC, OUT_JSON);
const data = JSON.parse(readFileSync(SRC, "utf8"));

const byViewport = {};
for (const r of data.results) {
  const v = (byViewport[r.viewport] ??= { total: 0, passed: 0 });
  v.total += 1;
  if (r.ok) v.passed += 1;
}

const lines = [
  "# Headless browser walk — 2026-12-26",
  "",
  `Base: ${data.base} (local production build). ${data.total} checks, ${data.total - data.failed} passed, ${data.failed} failed.`,
  "",
  "| Viewport | Checks | Passed | Failed |",
  "| --- | --- | --- | --- |",
];
for (const [name, v] of Object.entries(byViewport)) {
  lines.push(`| ${name}px | ${v.total} | ${v.passed} | ${v.total - v.passed} |`);
}
lines.push("", "## Checks per page", "", "| Viewport | Check | Result | Detail |", "| --- | --- | --- | --- |");
for (const r of data.results) {
  lines.push(`| ${r.viewport} | ${String(r.check).replaceAll("|", "/")} | ${r.ok ? "PASS" : "FAIL"} | ${String(r.detail).replaceAll("|", "/").replaceAll("\n", " ")} |`);
}
lines.push("");
writeFileSync(OUT_MD, `${lines.join("\n")}\n`);
console.log(`wrote ${OUT_JSON} and ${OUT_MD}: ${data.total} checks, ${data.failed} failed`);
