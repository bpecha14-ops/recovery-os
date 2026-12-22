/**
 * Embeddable widget and jurisdiction allowlist. The widget is the one route
 * third-party sites frame, so it is held to the strictest rules: only
 * allowlisted jurisdiction codes are ever read from the URL, no PII is
 * accepted or stored, no request leaves after load, no site chrome or tracker
 * is shipped, and only /widget may be framed (every other page stays
 * frame-denied).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import nextConfig from "../next.config";
import {
  allowedJurisdictionCodes,
  buildJurisdictions,
  jurisdictionByCode,
  jurisdictionCodeFor,
  normalizeJurisdictionParam,
} from "@/lib/jurisdictions";
import { buildWidgetData } from "@/lib/widget-data";
import { PROGRAMS } from "@/lib/programs-data";
import { programHref } from "@/lib/rights-packages";
import { SITE_URL } from "@/lib/site";

const root = join(process.cwd());
const read = (file: string): string => readFileSync(join(root, file), "utf8");

describe("jurisdiction allowlist", () => {
  it("normalizes known codes and rejects everything else", () => {
    expect(normalizeJurisdictionParam("us")).toBe("US");
    expect(normalizeJurisdictionParam("  eu ")).toBe("EU");
    expect(normalizeJurisdictionParam("DE")).toBe("DE");
    for (const bad of [null, undefined, "", "   ", "USA", "U", "U1", "XX", "ZZ", "'; DROP TABLE--", "<script>", "US&x=1", "ＵＳ", "us-jr", "../US"]) {
      expect(normalizeJurisdictionParam(bad), JSON.stringify(bad) ?? "null").toBeNull();
    }
  });

  it("has one entry per code and covers every catalog country", () => {
    const index = buildJurisdictions();
    const codes = allowedJurisdictionCodes();
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every((c) => /^[A-Z]{2}$/.test(c))).toBe(true);
    expect(index.unresolved).toEqual([]);
    for (const p of PROGRAMS) expect(codes, p.country).toContain(jurisdictionCodeFor(p.country));
    for (const code of ["US", "CA", "AU", "EU", "IN", "SG", "UK", "ZA"]) {
      expect(codes, code).toContain(code);
      expect(jurisdictionByCode(code)?.code).toBe(code);
    }
    // a catalog region sharing its code with a country is the single entry
    expect(jurisdictionByCode("EU")).toMatchObject({ kind: "region", name: "Europe" });
    expect(jurisdictionByCode("US")).toMatchObject({ kind: "region", name: "United States" });
    expect(jurisdictionByCode("XX")).toBeNull();
    expect(jurisdictionByCode("us")).toBeNull();
  });

  it("every jurisdiction's programCount equals the programs it lists", () => {
    const { jurisdictions, programs } = buildWidgetData();
    expect(jurisdictions).toHaveLength(allowedJurisdictionCodes().length);
    expect(jurisdictions.map((j) => j.code)).toEqual(allowedJurisdictionCodes());
    for (const j of jurisdictions) {
      expect(j.programCount).toBe(programs.filter((p) => p.code === j.code || p.region === j.code).length);
    }
  });
});

describe("widget data", () => {
  const all = buildWidgetData();

  it("ships only records that satisfy no-source-no-result", () => {
    const eligible = PROGRAMS.filter(
      (p) =>
        p.verification.status === "verified" &&
        /^https:\/\//.test(p.sourceUrl) &&
        /^https:\/\//.test(p.applyUrl) &&
        Boolean(p.verification.lastChecked) &&
        p.steps.length > 0,
    );
    expect(all.programs).toHaveLength(eligible.length);
    for (const w of all.programs) {
      const p = PROGRAMS.find((x) => x.id === w.id);
      expect(w.title).toBe(p!.name);
      expect(w.amount).toBe(p!.amount);
      expect(w.deadlines).toBe(p!.deadlines);
      expect(w.checkedAt).toBe(p!.verification.lastChecked);
      expect(w.sourceUrl).toMatch(/^https:\/\//);
      expect(w.applyUrl).toMatch(/^https:\/\//);
      expect(w.nextStep).toBe(p!.steps[0]);
      expect(w.nextStep.length).toBeGreaterThan(0);
      expect(w.code).toBe(jurisdictionCodeFor(p!.country));
      // the widget links to the same program page the site uses
      expect(w.path).toBe(programHref(p!));
    }
    const titles = all.programs.map((w) => w.title);
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
  });

  it("a jurisdiction variant lists exactly that jurisdiction's programs", () => {
    for (const code of ["US", "CA", "DE", "EU", "AF"]) {
      const scoped = buildWidgetData(code);
      expect(scoped.programs.length).toBeGreaterThan(0);
      for (const p of scoped.programs) expect(p.code === code || p.region === code).toBe(true);
    }
    expect(buildWidgetData(null).programs).toHaveLength(all.programs.length);
  });

  it("no free-text from the visitor can reach the data: unknown codes give an empty list", () => {
    expect(buildWidgetData("XX").programs).toEqual([]);
    expect(buildWidgetData("'; DROP TABLE programs--").programs).toEqual([]);
  });
});

describe("widget route ships no network, storage or tracker code", () => {
  const FILES = [
    "src/components/widget/widget-app.tsx",
    "src/app/widget/page.tsx",
    "src/app/widget/[code]/page.tsx",
    "src/app/widget/error.tsx",
    "src/app/layout.tsx",
  ];
  const FORBIDDEN =
    /\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|document\.cookie|sendBeacon|new\s+WebSocket|EventSource|axios\(|\/api\/|track\(|gtag\(|googletagmanager|posthog|plausible|umami|vercel\/analytics|@vercel|next\/font|SiteHeader|SiteFooter|SiteChrome|AiGuide|PageViewTracker|site-css|globals\.css/i;

  it("source files contain no request, storage, analytics or site-chrome code", () => {
    for (const file of FILES) {
      const text = read(file);
      expect(text, `${file} must stay free of network/storage/tracker code`).not.toMatch(FORBIDDEN);
    }
  });

  it("the widget component imports React and constants only", () => {
    const imports = [...read("src/components/widget/widget-app.tsx").matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    expect(imports.every((s) => ["react", "@/lib/site", "@/lib/widget-data"].includes(s))).toBe(true);
    // widget-data is imported as types only, so no data layer reaches the bundle
    expect(read("src/components/widget/widget-app.tsx")).toMatch(/import type \{ WidgetJurisdiction, WidgetProgram \} from "@\/lib\/widget-data"/);
    expect(SITE_URL).toBe("https://civicclaim.tech");
  });

  it("reads only the jurisdiction and theme parameters, allowlisted", () => {
    const text = read("src/components/widget/widget-app.tsx");
    expect([...text.matchAll(/params\.get\("([a-z]+)"\)/g)].map((m) => m[1])).toEqual(["jurisdiction", "theme"]);
    expect(text).toMatch(/jurisdictions\.some\(\(x\) => x\.code === j\.trim\(\)\.toUpperCase\(\)\)/);
    expect(text).not.toMatch(/history\.(push|replace)State|location\.hash|location\.search\s*=/);
  });

  it("outbound links leak neither the visitor nor link equity", () => {
    const text = read("src/components/widget/widget-app.tsx");
    expect(text.match(/rel="noopener noreferrer nofollow"/g)).toHaveLength(2);
    expect(text.match(/referrerPolicy="no-referrer"/g)).toHaveLength(2);
    // the one raw-HTML write is the static inline stylesheet, never data
    expect(text.match(/dangerouslySetInnerHTML/g)).toHaveLength(1);
    expect(text).toMatch(/dangerouslySetInnerHTML=\{\{ __html: STYLE \}\}/);
    const style = text.slice(text.indexOf("const STYLE = `") + 16, text.indexOf("`;", text.indexOf("const STYLE = `")));
    expect(style).not.toContain("${");
  });

  it("renders from the bare root layout: no header, footer, fonts, stylesheet or beacon", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout).not.toMatch(/import\s+.*(SiteChrome|site-chrome|site-css|globals\.css|next\/font|track)/);
    expect(layout).toMatch(/<html lang="en" dir="ltr"/);
    expect(read("src/app/(site)/layout.tsx")).toMatch(/import \{ SiteChrome \}|<SiteChrome>/);
  });

  it("widget pages are noindex and only allowlisted codes are pre-rendered", () => {
    const page = read("src/app/widget/page.tsx");
    expect(page).toMatch(/robots:\s*\{\s*index:\s*false,\s*follow:\s*false/);
    const scoped = read("src/app/widget/[code]/page.tsx");
    expect(scoped).toMatch(/export const dynamicParams = false/);
    expect(scoped).toMatch(/allowedJurisdictionCodes\(\)\.map/);
    expect(scoped).toMatch(/if \(!jurisdiction\) notFound\(\)/);
    expect(scoped).toMatch(/robots:\s*\{\s*index:\s*false,\s*follow:\s*false/);
  });

  it("the error state stays inside the frame and sends nothing", () => {
    const text = read("src/app/widget/error.tsx");
    expect(text).toMatch(/could not load this list/);
    expect(text).toMatch(/https:\/\/civicclaim\.tech\/coverage/);
    expect(text).not.toMatch(FORBIDDEN);
  });
});

describe("response headers scope framing to the widget only", () => {
  let rules: Array<{ source: string; headers?: Array<{ key: string; value: string }> }> = [];
  beforeAll(async () => {
    rules = ((await nextConfig.headers?.()) ?? []) as typeof rules;
  });

  /** Headers a path ends up with: later matching rules override earlier ones with the same key. */
  const resolve = (path: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const rule of rules) {
      const source = rule.source;
      const matches = source === "/:path*" || (source === "/widget/:path*" && (path === "/widget" || path.startsWith("/widget/")));
      if (!matches) continue;
      for (const h of rule.headers ?? []) out[h.key] = h.value;
    }
    return out;
  };

  it("/widget and /widget/[code] allow any host to frame them", () => {
    for (const path of ["/widget", "/widget/US"]) {
      const h = resolve(path);
      expect(h["Content-Security-Policy"], path).toMatch(/frame-ancestors \*/);
      expect(h["Content-Security-Policy"], path).not.toMatch(/frame-ancestors 'none'/);
      expect(h["X-Frame-Options"], path).toBe("ALLOWALL");
      expect(h["Content-Security-Policy"], path).toMatch(/connect-src 'self'/);
      expect(h["Content-Security-Policy"], path).toMatch(/default-src 'self'/);
      expect(h["X-Content-Type-Options"], path).toBe("nosniff");
    }
  });

  it("every other page stays frame-denied", () => {
    for (const path of ["/", "/embed", "/audit", "/health", "/data", "/programs/us/us-eitc", "/api/ai-chat"]) {
      const h = resolve(path);
      expect(h["Content-Security-Policy"], path).toMatch(/frame-ancestors 'none'/);
      expect(h["X-Frame-Options"], path).toBe("DENY");
      expect(h["Content-Security-Policy"], path).toMatch(/default-src 'self'/);
    }
    expect(rules.filter((r) => r.headers?.some((h) => h.value.includes("frame-ancestors *")))).toHaveLength(1);
  });

  it("the embed snippet points at the production widget only", () => {
    const builder = read("src/components/civic/embed-builder.tsx");
    expect(builder).toMatch(/`\$\{SITE_URL\}\/widget\/\$\{encodeURIComponent\(code\)\}\?theme=\$\{theme\}`/);
    expect(builder).toMatch(/referrerpolicy="no-referrer"/);
    expect(builder).not.toMatch(/localhost|vercel\.app|recovery-os/);
    const defaults = SITE_URL;
    expect(defaults).not.toMatch(/vercel\.app|localhost/);
  });
});

describe("new routes and files carry no legacy brand or stale host", () => {
  const files = [
    "src/app/widget/page.tsx",
    "src/app/widget/[code]/page.tsx",
    "src/app/widget/error.tsx",
    "src/components/widget/widget-app.tsx",
    "src/components/civic/embed-builder.tsx",
    "src/components/civic/source-health-table.tsx",
    "src/components/civic/not-found-content.tsx",
    "src/components/civic/site-chrome.tsx",
    "src/lib/widget-data.ts",
    "src/lib/jurisdictions.ts",
    "src/lib/rule-pack.ts",
    "src/lib/source-health.ts",
    "src/lib/source-health-loader.ts",
    "src/lib/audit-report.ts",
    "src/lib/audit-loader.ts",
    "src/lib/audit-baseline.ts",
    "src/lib/site.ts",
    "public/data/civicclaim-rules.v1.json",
    "public/schemas/civicclaim-rules.v1.schema.json",
    "data/audits/scenarios.json",
    "README.md",
    "RUN_CIVICCLAIM_AUDIT_RU.md",
    "public/llms.txt",
    "public/llms-full.txt",
  ];
  const walk = (dir: string): string[] =>
    readdirSync(join(root, dir)).flatMap((name) => {
      const rel = `${dir}/${name}`;
      return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
    });
  const dirs = ["src/app/widget", "src/app/(site)/health", "src/app/(site)/embed", "src/app/(site)/audit", ".github", "scripts/lib"];

  it("no RecoveryOS / CivicClaim OS string anywhere in the shipped v2 surface", () => {
    for (const file of [...files, ...dirs.flatMap(walk), "scripts/check-sources.mjs", "scripts/export-rules.mjs", "scripts/run-benefits-audit.mjs"]) {
      const text = read(file);
      expect(text, `${file} still names the old brand`).not.toMatch(/RecoveryOS|CivicClaim\s?OS/);
    }
  });

  it("new pages link only to civicclaim.tech, never to the old host or repo slug", () => {
    for (const file of [...dirs.flatMap(walk), ...files.filter((f) => f.startsWith("src/") || f.startsWith("public/llms"))]) {
      expect(read(file), `${file} references the old deployment host`).not.toMatch(/recovery-os-one\.vercel\.app/);
    }
  });
});
