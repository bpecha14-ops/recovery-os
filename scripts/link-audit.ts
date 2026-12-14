// Phase 3 link audit: extract every internal href/Link target from the
// source and verify each one resolves to a real route or public file.
// Usage: node --experimental-strip-types scripts/link-audit.ts
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const SRC = join(process.cwd(), "src");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(tsx?|mjs)$/.test(f)) out.push(p);
  }
  return out;
}

const files = walk(SRC);
const hrefs = new Set<string>();
const dead = new Set<string>();
for (const f of files) {
  const src = readFileSync(f, "utf8");
  // href="/..." or href="..." inside Link — plus url="/..." metadata
  for (const m of src.matchAll(/href=\{?["'`]([^"'`]+)["'`]/g)) {
    hrefs.add(m[1]!);
  }
}

const APP_ROUTES = new Set<string>([
  "/", "/about", "/admin", "/business", "/contribute", "/coverage",
  "/data", "/impact", "/method", "/privacy", "/terms", "/tools",
  "/sitemap.xml",
]);

function routeExists(href: string): boolean {
  if (!href.startsWith("/")) return true; // external / mailto / anchor
  const [path] = href.split("#");
  const clean = path.split("?")[0]!;
  if (APP_ROUTES.has(clean) || clean === "") return true;
  if (clean.startsWith("/programs/")) {
    // /programs/<country>/<id> — validate against the catalog
    const parts = clean.split("/").filter(Boolean); // ["programs", country, id]
    if (parts.length === 3) {
      try {
        const registry = readFileSync(
          join(process.cwd(), "src/lib/programs-data.ts"), "utf8");
        const id = decodeURIComponent(parts[2]!);
        return registry.includes(`id: "${id}"`);
      } catch {
        return false;
      }
    }
    return false;
  }
  // public files (robots.txt, llms.txt, logo.svg, og-image.png…)
  if (existsSync(join(process.cwd(), "public", clean.replace(/^\//, "")))) {
    return true;
  }
  // api routes
  if (clean.startsWith("/api/")) {
    const apiPath = join(process.cwd(), "src/app", clean, "route.ts");
    return existsSync(apiPath);
  }
  return false;
}

for (const href of hrefs) {
  if (href === "#" || href === "") {
    dead.add(`EMPTY/DEAD: ${href}`);
    continue;
  }
  if (!routeExists(href)) dead.add(`404: ${href}`);
}

console.log(`checked ${hrefs.size} distinct hrefs`);
if (dead.size) {
  console.log("PROBLEMS:");
  for (const d of [...dead].sort()) console.log(" ", d);
  process.exit(1);
}
console.log("all internal links resolve ✔");
