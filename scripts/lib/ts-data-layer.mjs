// Registers the TypeScript resolve hook so a plain-Node script can import
// the data layer (`src/lib/*.ts`) without a bundler. Call `await tsDataLayer()`
// and then import the data modules.
import { register } from "node:module";

export async function registerTsResolve() {
  register("./ts-resolve-hooks.mjs", import.meta.url);
}
