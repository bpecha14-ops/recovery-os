// Node ESM resolve hook: lets plain `node script.mjs` import the repo's
// TypeScript data modules directly (Node >= 22.18 / 24 strips types).
// The data files use bundler-style extensionless imports ("./data-sources"),
// which native Node ESM does not resolve, so this hook retries with ".ts".
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    const last = specifier.split("/").pop() ?? "";
    const extless = specifier.startsWith(".") && !last.includes(".");
    if (extless && err?.code === "ERR_MODULE_NOT_FOUND") {
      return nextResolve(`${specifier}.ts`, context);
    }
    throw err;
  }
}
