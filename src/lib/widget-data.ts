/**
 * Data the embeddable widget ships — a slim projection of the verified
 * catalog. Built at build time on the server and handed to the widget as
 * props: the widget makes no request after load and never imports the full
 * data layer into its bundle.
 */
import { PROGRAMS, type Program } from "./programs-data";
import { jurisdictions, type Jurisdiction } from "./jurisdictions";

export interface WidgetProgram {
  id: string;
  /** ISO code of the country (or EU) the program belongs to */
  code: string;
  /** catalog region code (US, CA, EU, AU, ME, AS, AF) */
  region: string;
  title: string;
  category: string;
  agency: string;
  amount: string;
  deadlines: string;
  checkedAt: string;
  sourceUrl: string;
  applyUrl: string;
  nextStep: string;
  situations: string[];
  income: string | null;
  path: string;
}

export interface WidgetJurisdiction {
  code: string;
  name: string;
  kind: Jurisdiction["kind"];
  programCount: number;
}

function slim(p: Program, code: string): WidgetProgram {
  return {
    id: p.id,
    code,
    region: p.region,
    title: p.name,
    category: p.category,
    agency: p.agency,
    amount: p.amount,
    deadlines: p.deadlines,
    checkedAt: p.verification.lastChecked,
    sourceUrl: p.sourceUrl,
    applyUrl: p.applyUrl,
    nextStep: p.steps[0] ?? "",
    situations: p.criteria?.situations ?? [],
    income: p.criteria?.income ?? null,
    path: `/programs/${p.country.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}/${p.id}`,
  };
}

/**
 * Only records that satisfy "no source, no result" reach the widget. With a
 * `code`, only that jurisdiction's programs are embedded — the widget's
 * per-jurisdiction pages stay small.
 */
export function buildWidgetData(code?: string | null): { jurisdictions: WidgetJurisdiction[]; programs: WidgetProgram[] } {
  const index = jurisdictions();
  const all: WidgetProgram[] = [];
  for (const p of PROGRAMS) {
    const c = index.byCountry.get(p.country) ?? null;
    if (!c || p.verification.status !== "verified") continue;
    if (!/^https:\/\//.test(p.sourceUrl) || !/^https:\/\//.test(p.applyUrl)) continue;
    if (!p.verification.lastChecked || !p.steps.length) continue;
    all.push(slim(p, c));
  }
  all.sort((a, b) => a.title.localeCompare(b.title));
  const programs = code
    ? all.filter((p) => p.code === code || p.region === code)
    : all;
  return {
    jurisdictions: index.list.map((j) => ({
      code: j.code,
      name: j.name,
      kind: j.kind,
      programCount: all.filter((p) => p.code === j.code || p.region === j.code).length,
    })),
    programs,
  };
}
