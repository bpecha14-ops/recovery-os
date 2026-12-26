// Collects every official link the data layer ships — no hardcoded URL
// list. Three sources, all read live from `src/lib`:
//   1. programs            — sourceUrl + applyUrl, each with lastChecked
//   2. World Library       — the unclaimed-money registry, one entry per source
//   3. data-source catalog — the open data registry on /data
// The returned entries are what scripts/check-sources.mjs requests and what
// data/source-health.json stores, keyed by stable ids so the /health page
// can join on them.

import { registerTsResolve } from "./ts-data-layer.mjs";

const HTTPS = /^https:\/\//i;
const HTTP = /^https?:\/\//i;

export const KINDS = ["program-source", "program-apply", "registry-source", "catalog-source"];

export const KIND_LABELS = {
  "program-source": "Program source",
  "program-apply": "Program application page",
  "registry-source": "World Library registry",
  "catalog-source": "Open data source",
};

/** Whether an id belongs to the World Library (the 65 registry sources). */
export function isRegistryEntry(e) {
  return e.kind === "registry-source";
}

/** Same rule as src/lib/rights-packages.ts `programHref` (tests enforce parity). */
export function programPath(p) {
  const slug = p.country.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `/programs/${slug}/${p.id}`;
}

export async function collectSourceEntries() {
  await registerTsResolve();
  const { PROGRAMS } = await import("../../src/lib/programs-data.ts");
  const { WORLD_COUNTRIES } = await import("../../src/lib/world-registry.ts");
  const { DATA_SOURCES, REGIONS } = await import("../../src/lib/data-sources.ts");

  const regionName = Object.fromEntries(REGIONS.map((r) => [r.code, r.name]));
  const entries = [];
  const errors = [];
  const ids = new Set();
  const push = (e) => {
    if (ids.has(e.id)) {
      errors.push(`duplicate id ${e.id} (${e.url})`);
      return;
    }
    ids.add(e.id);
    entries.push(e);
  };

  for (const p of PROGRAMS) {
    const base = {
      jurisdiction: p.country,
      region: p.region,
      programId: p.id,
      programPath: programPath(p),
      checkedAt: p.verification?.lastChecked ?? null,
    };
    if (p.verification?.status !== "verified" && p.verification?.status !== "needs-review") {
      errors.push(`program ${p.id} has an unknown verification status — excluded from export and health`);
      continue;
    }
    // A needs-review record keeps its links here: people are sent to the
    // official page to check the facts, so that page is still health-checked.
    push({ ...base, id: `program:${p.id}:source`, kind: "program-source", title: p.name, operator: p.agency, url: p.sourceUrl });
    push({ ...base, id: `program:${p.id}:apply`, kind: "program-apply", title: `${p.name} — application page`, operator: p.agency, url: p.applyUrl });
  }

  for (const c of WORLD_COUNTRIES) {
    for (const s of c.sources ?? []) {
      push({
        id: `registry:${c.code}:${s.id}`,
        kind: "registry-source",
        title: s.title,
        operator: s.operator,
        jurisdiction: c.name,
        countryCode: c.code,
        url: s.url,
        checkedAt: null,
      });
    }
  }

  for (const s of DATA_SOURCES) {
    push({
      id: `catalog:${s.id}`,
      kind: "catalog-source",
      title: s.name,
      operator: s.agency,
      jurisdiction: regionName[s.region] ?? s.region,
      region: s.region,
      url: s.url,
      checkedAt: null,
    });
  }

  for (const e of entries) {
    if (!HTTP.test(e.url)) errors.push(`${e.id}: not an http(s) URL — ${e.url}`);
    else if (!HTTPS.test(e.url)) errors.push(`${e.id}: plain http URL — ${e.url}`);
  }

  entries.sort((a, b) => a.id.localeCompare(b.id));
  return { entries, errors };
}
