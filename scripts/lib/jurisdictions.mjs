// Jurisdictions for the widget's `?jurisdiction=` parameter and for the
// rule-pack export. Thin wrapper over src/lib/jurisdictions.ts so scripts
// and the app share one allowlist.

import { registerTsResolve } from "./ts-data-layer.mjs";

export async function buildJurisdictions() {
  await registerTsResolve();
  const { buildJurisdictions: build } = await import("../../src/lib/jurisdictions.ts");
  return build();
}
