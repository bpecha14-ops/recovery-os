/**
 * Live counts computed straight from the data layer — for SERVER-side
 * copy only (metadata, JSON-LD, /business). Importing this module pulls
 * programs-data.ts (141 KB) and world-registry.ts into the bundle, so
 * never import it from a "use client" component: client-side surfaces
 * use the slim PROGRAM_COUNTS snapshot in data-sources.ts, whose
 * equality with these values is enforced by tests/counts.test.ts.
 */
import { PROGRAMS } from "./programs-data";
import { WORLD_COUNTRIES } from "./world-registry";

/** Verified programs in the catalog (all carry a government source). */
export const PROGRAM_TOTAL = PROGRAMS.length;

/** Distinct countries covered by the verified program catalog. */
export const COUNTRY_TOTAL = new Set(PROGRAMS.map((p) => p.country)).size;

/** Markets in the World Library of unclaimed-money registries. */
export const MARKET_TOTAL = WORLD_COUNTRIES.length;
