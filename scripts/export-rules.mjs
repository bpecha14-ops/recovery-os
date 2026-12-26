#!/usr/bin/env node
// Open Rule-Pack export — pure Node ESM, zero LLM calls.
//
// Turns every verified program in the data layer into a public rule pack:
//   public/data/civicclaim-rules.v1.json            (CC BY 4.0 bulk export)
//   public/schemas/civicclaim-rules.v1.schema.json  (JSON Schema 2020-12)
//
// The schema enforces the catalog's core rule — "no source, no result":
// a rule without an https official source, a check date, a status of
// "verified", a verified fact statement and a next step is invalid.
//
// A record whose key facts could not be confirmed on the official page is
// marked "needs-review" in the data layer. It is never published as a
// rule: it is listed in `underReview` with the reason, so the export is
// complete about what it withholds.
//
//   node scripts/export-rules.mjs             regenerate if different
//   node scripts/export-rules.mjs --check     exit 1 when the committed files
//                                             differ from the data layer
//   node scripts/export-rules.mjs --build-hook  prebuild: regenerate, or exit
//                                             0 with a notice when the Node
//                                             version cannot run the script
//
// Output is deterministic (no timestamps), so a byte comparison is a true
// freshness check.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { registerTsResolve } from "./lib/ts-data-layer.mjs";
import { buildJurisdictions } from "./lib/jurisdictions.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DATA = resolve(ROOT, "public/data/civicclaim-rules.v1.json");
const OUT_SCHEMA = resolve(ROOT, "public/schemas/civicclaim-rules.v1.schema.json");
const SCHEMA_PATH = "/schemas/civicclaim-rules.v1.schema.json";

/** True when this Node can strip TypeScript types natively (>= 22.18 / 23.6). */
export function canRunTypeScript() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  return major > 22 || (major === 22 && minor >= 18);
}

const QUOTE_NOTE =
  "The verified fact statement of the CivicClaim record (its amount and deadline fields), " +
  "cross-checked by a person against the official source on checkedAt. It is not a verbatim " +
  "excerpt of the source page.";

export const SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: `https://civicclaim.tech${SCHEMA_PATH}`,
  title: "CivicClaim Rules v1",
  description:
    "Open rule pack of verified statutory benefits and compensation programs. " +
    "No source, no result: every rule carries an https official source, a check date, " +
    "status 'verified', a verified fact statement and a concrete next step. A record " +
    "that cannot meet this schema is not published; a record whose facts could not be " +
    "confirmed on the official page is listed in 'underReview' with the reason.",
  type: "object",
  additionalProperties: false,
  required: ["$schema", "name", "version", "license", "licenseUrl", "attribution", "counts", "dataHash", "rules"],
  properties: {
    $schema: { type: "string", pattern: "^/schemas/civicclaim-rules\\.v1\\.schema\\.json$" },
    name: { const: "CivicClaim Rules v1" },
    version: { type: "string", pattern: "^\\d+\\.\\d+\\.\\d+$" },
    license: { const: "CC-BY-4.0" },
    licenseUrl: { const: "https://creativecommons.org/licenses/by/4.0/" },
    attribution: { type: "string", minLength: 20 },
    counts: {
      type: "object",
      additionalProperties: false,
      required: ["rules", "jurisdictions", "regions"],
      properties: {
        rules: { type: "integer", minimum: 1 },
        jurisdictions: { type: "integer", minimum: 1 },
        regions: { type: "integer", minimum: 1 },
      },
    },
    dataHash: { type: "string", pattern: "^sha256:[0-9a-f]{64}$" },
    rules: {
      type: "array",
      minItems: 1,
      items: { $ref: "#/$defs/rule" },
    },
    underReview: {
      description:
        "Records withheld from 'rules' because a key fact could not be confirmed on the " +
      "official page. Present only when there is at least one.",
      type: "array",
      minItems: 1,
      items: { $ref: "#/$defs/underReviewEntry" },
    },
  },
  $defs: {
    underReviewEntry: {
      type: "object",
      additionalProperties: false,
      required: ["id", "title", "jurisdiction", "reason", "sourceUrl", "path"],
      properties: {
        id: { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" },
        title: { type: "string", minLength: 4 },
        jurisdiction: { $ref: "#/$defs/jurisdiction" },
        reason: { type: "string", minLength: 20 },
        lastChecked: { type: "string", format: "date" },
        sourceUrl: { type: "string", pattern: "^https://" },
        path: { type: "string", pattern: "^/programs/[a-z0-9-]+/[a-z0-9-]+$" },
      },
    },
    jurisdiction: {
      type: "object",
      additionalProperties: false,
      required: ["code", "name", "region"],
      properties: {
        code: { type: "string", pattern: "^[A-Z]{2}$" },
        name: { type: "string", minLength: 2 },
        region: { type: "string", pattern: "^[A-Z]{2}$" },
      },
    },
    officialQuote: {
      description:
        "The fact statement the record was verified against. 'verbatim' is false unless " +
        "the data layer holds a word-for-word excerpt of the source page.",
      type: "object",
      additionalProperties: false,
      required: ["text", "verbatim", "basis", "note"],
      properties: {
        text: { type: "string", minLength: 20 },
        verbatim: { type: "boolean" },
        basis: { enum: ["verified-data-record", "source-excerpt"] },
        note: { type: "string", minLength: 20 },
      },
    },
    nextStep: {
      type: "object",
      additionalProperties: false,
      required: ["action", "url"],
      properties: {
        action: { type: "string", minLength: 10 },
        url: { type: "string", pattern: "^https://" },
      },
    },
    rule: {
      type: "object",
      additionalProperties: false,
      required: [
        "id", "jurisdiction", "title", "category", "agency", "summary",
        "sourceUrl", "applyUrl", "officialQuote", "checkedAt", "status",
        "nextStep", "steps", "documents", "eligibility", "path",
      ],
      properties: {
        id: { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" },
        jurisdiction: { $ref: "#/$defs/jurisdiction" },
        title: { type: "string", minLength: 4 },
        category: {
          enum: [
            "benefit", "compensation", "refund", "pension", "tax-credit",
            "healthcare", "housing", "unclaimed", "disaster",
          ],
        },
        agency: { type: "string", minLength: 3 },
        summary: { type: "string", minLength: 20 },
        sourceUrl: { type: "string", pattern: "^https://" },
        applyUrl: { type: "string", pattern: "^https://" },
        officialQuote: { $ref: "#/$defs/officialQuote" },
        amount: { type: "string", minLength: 3 },
        deadlines: { type: "string", minLength: 3 },
        checkedAt: { type: "string", format: "date" },
        status: { const: "verified" },
        nextStep: { $ref: "#/$defs/nextStep" },
        steps: { type: "array", minItems: 1, items: { type: "string", minLength: 8 } },
        documents: { type: "array", items: { type: "string" } },
        eligibility: { type: "object" },
        path: { type: "string", pattern: "^/programs/[a-z0-9-]+/[a-z0-9-]+$" },
      },
    },
  },
};

function fail(message) {
  throw new Error(`export-rules: ${message}`);
}

/** Build the rule pack from the live data layer. Throws when a record breaks the invariant. */
export async function buildRulePack() {
  await registerTsResolve();
  const { PROGRAMS } = await import("../src/lib/programs-data.ts");
  const juris = await buildJurisdictions();
  if (juris.unresolved.length) {
    fail(`no ISO code for program countr${juris.unresolved.length === 1 ? "y" : "ies"}: ${juris.unresolved.join(", ")}`);
  }
  const today = new Date().toISOString().slice(0, 10);
  const seen = new Set();
  const underReview = [];
  const rules = PROGRAMS.flatMap((p) => {
    const code = juris.byCountry.get(p.country);
    if (!code) fail(`${p.id}: no jurisdiction code`);
    if (seen.has(p.id)) fail(`duplicate id ${p.id}`);
    seen.add(p.id);
    if (p.verification?.status === "needs-review") {
      const reason = typeof p.verification.reason === "string" ? p.verification.reason.trim() : "";
      if (!reason) fail(`${p.id}: needs-review without a reason`);
      if (!/^https:\/\//.test(p.sourceUrl ?? "")) fail(`${p.id}: sourceUrl is not https`);
      const path = `/programs/${p.country.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}/${p.id}`;
      underReview.push({
        id: p.id,
        title: p.name,
        jurisdiction: { code, name: p.country, region: p.region },
        reason,
        lastChecked: p.verification.lastChecked,
        sourceUrl: p.sourceUrl,
        path,
      });
      return [];
    }
    if (p.verification?.status !== "verified") fail(`${p.id}: not verified — not exported`);
    if (!/^https:\/\//.test(p.sourceUrl ?? "")) fail(`${p.id}: sourceUrl is not https`);
    if (!/^https:\/\//.test(p.applyUrl ?? "")) fail(`${p.id}: applyUrl is not https`);
    const checkedAt = p.verification?.lastChecked;
    if (!checkedAt || Number.isNaN(Date.parse(checkedAt))) fail(`${p.id}: no check date`);
    if (checkedAt > today) fail(`${p.id}: check date is in the future (${checkedAt})`);
    const first = (p.steps ?? []).find((s) => typeof s === "string" && s.trim().length >= 10);
    if (!first) fail(`${p.id}: no next step`);
    return {
      id: p.id,
      jurisdiction: { code, name: p.country, region: p.region },
      title: p.name,
      category: p.category,
      agency: p.agency,
      summary: p.summary,
      sourceUrl: p.sourceUrl,
      applyUrl: p.applyUrl,
      officialQuote: {
        text: `${p.amount}${/[.!?:]$/.test(p.amount) ? " " : ". "}${p.deadlines}`,
        verbatim: false,
        basis: "verified-data-record",
        note: QUOTE_NOTE,
      },
      amount: p.amount,
      deadlines: p.deadlines,
      checkedAt,
      status: "verified",
      nextStep: { action: first, url: p.applyUrl },
      steps: p.steps,
      documents: p.documents ?? [],
      eligibility: p.criteria ?? {},
      path: `/programs/${p.country.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}/${p.id}`,
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
  underReview.sort((a, b) => a.id.localeCompare(b.id));

  const rulesJson = JSON.stringify(rules);
  return {
    $schema: SCHEMA_PATH,
    name: "CivicClaim Rules v1",
    version: "1.0.0",
    license: "CC-BY-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution: "CivicClaim (civicclaim.tech) — program metadata compiled from official government sources; CC BY 4.0",
    counts: {
      rules: rules.length,
      jurisdictions: new Set(rules.map((r) => r.jurisdiction.code)).size,
      regions: new Set(rules.map((r) => r.jurisdiction.region)).size,
    },
    dataHash: `sha256:${createHash("sha256").update(rulesJson).digest("hex")}`,
    rules,
    ...(underReview.length ? { underReview } : {}),
  };
}

function serialize(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function writeIfChanged(file, text, mode) {
  let current = null;
  try {
    current = readFileSync(file, "utf8").trimEnd();
  } catch {
    current = null; // file does not exist yet
  }
  if (current === text.trimEnd()) return "fresh";
  if (mode === "check") return "stale";
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return "written";
}

async function main() {
  const mode = process.argv.includes("--check") ? "check" : "build-hook";
  const pack = await buildRulePack();
  const results = [
    [OUT_SCHEMA, writeIfChanged(OUT_SCHEMA, serialize(SCHEMA), mode)],
    [OUT_DATA, writeIfChanged(OUT_DATA, serialize(pack), mode)],
  ];
  for (const [file, state] of results) console.log(`${state.padEnd(8)} ${file.slice(ROOT.length + 1)}`);
  console.log(`rules ${pack.counts.rules} · jurisdictions ${pack.counts.jurisdictions} · regions ${pack.counts.regions} · ${pack.dataHash}`);
  if (pack.underReview) console.log(`under review (not exported as rules): ${pack.underReview.map((r) => r.id).join(", ")}`);
  if (mode === "check" && results.some(([, state]) => state === "stale")) {
    console.error("export-rules: committed export differs from the data layer — run `node scripts/export-rules.mjs`");
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--build-hook") && !canRunTypeScript()) {
    console.log(`[build] rule-pack export skipped: Node ${process.versions.node} cannot import the TypeScript data layer; the committed export is used.`);
  } else {
    main().catch((err) => {
      console.error(err.message ?? err);
      process.exitCode = 1;
    });
  }
}
