// One-off lint codemod: convert `export default { ... }` to a named
// const + `export default <name>;` in the i18n dictionary sections, so
// eslint's import/no-anonymous-default-export stays clean for good.
// Usage: node scripts/lint-fix-anonymous-defaults.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(process.cwd(), "src/lib/i18n/dictionaries/sections");

const camel = (base) =>
  base
    .split("-")
    .map((p, i) => (i === 0 ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join("") + "Dict";

let changed = 0;
for (const f of readdirSync(DIR)) {
  if (!f.endsWith(".ts")) continue;
  const p = join(DIR, f);
  const src = readFileSync(p, "utf8");
  const m = src.match(/^export default \{\r?\n/m);
  if (!m) continue;
  const name = camel(f.replace(/\.ts$/, ""));
  const out = src
    .replace(/^export default \{\r?\n/m, `const ${name} = {\n`)
    .replace(/\};\s*$/, `};\n\nexport default ${name};\n`);
  if (out !== src) {
    writeFileSync(p, out);
    changed++;
    console.log("fixed:", f);
  }
}
console.log(changed, "files updated");
