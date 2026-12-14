// Data-layer count audit helper (used by the Phase 2 audit; the same
// assertions are pinned in tests/counts.test.ts).
import { PROGRAMS } from "../src/lib/programs-data";
import { WORLD_COUNTRIES, WORLD_SOURCE_COUNT } from "../src/lib/world-registry";

const byCat: Record<string, number> = {};
const byCatCountries: Record<string, Set<string>> = {};
for (const p of PROGRAMS) {
  byCat[p.category] = (byCat[p.category] ?? 0) + 1;
  (byCatCountries[p.category] ??= new Set()).add(p.country);
}
console.log("total programs:", PROGRAMS.length);
console.log("distinct countries:", new Set(PROGRAMS.map((p) => p.country)).size);
for (const [k, v] of Object.entries(byCat).sort((a, b) => b[1] - a[1]))
  console.log(`${k}: ${v} (across ${byCatCountries[k].size} countries)`);
console.log("world markets:", WORLD_COUNTRIES.length);
console.log("world sources:", WORLD_SOURCE_COUNT);
