import type { Metadata } from "next";
import Link from "next/link";
import { AccessRequestForm } from "./access-form";

/**
 * /business — "For organizations": the API offering. Who it is for,
 * what the API surface includes, the access model (no published price —
 * but the mechanics are explicit, so no one has to guess), and the
 * access-request form. Individuals never pay; requests are never sold.
 */

export const metadata: Metadata = {
  title: "For organizations",
  description:
    "The CivicClaim API: a verified registry of benefits, compensations and unclaimed-money programs across 28 countries — with source URLs, quotes and last-checked dates on every record. Sandbox free, production by request.",
  alternates: { canonical: "/business" },
};

const AUDIENCES = [
  {
    title: "Banks & fintechs",
    note: "Help customers find dormant accounts, unclaimed deposits and refunds waiting for them — retention with a public-service feel, built on official registries, not scraped lists.",
  },
  {
    title: "Employers & HR platforms",
    note: "Pre-tax season: show employees the credits and benefits they qualify for (EITC, SNAP, local programs) with official links and zero personal data leaving your system.",
  },
  {
    title: "Benefits administrators & insurers",
    note: "Track official program rules and deadlines across markets — with the freshness metadata to know exactly when a figure was last checked against the source.",
  },
  {
    title: "Legal aid, libraries & social services",
    note: "Embed the verified program finder in your own site: the same data individuals get for free, framed inside your service, always with the official claim link.",
  },
  {
    title: "Researchers & journalists",
    note: "The compiled registry with per-market source lists, estimates and their methodology — citable, reproducible, downloadable under CC BY 4.0.",
  },
  {
    title: "Government agencies",
    note: "See how your programs are indexed, quoted and dated — and get change alerts when your official pages move, so the record can be re-verified.",
  },
];

const SURFACE = [
  {
    title: "Program registry — 28 countries",
    note: "Every record: official source URL, exact quote from the source, verification status, last-checked date, plain-language eligibility summary. REST/JSON, read-only.",
  },
  {
    title: "Deterministic eligibility rules",
    note: "The same versioned rule packages that drive the public wizard — plain files, no AI in the decision path. Same answers in, same answers out, always explainable.",
  },
  {
    title: "Freshness & change metadata",
    note: "Validity windows and auto-expiry on every package; webhooks fire on re-verification so your integration never serves a stale figure silently.",
  },
  {
    title: "Search & lookup",
    note: "Country, category, situation and keyword search across the registry — the engine behind the public search, available programmatically.",
  },
  {
    title: "Bulk data feeds",
    note: "Per-market packages with the full source list — the same data individuals browse, as versioned dumps. Self-serve under CC BY 4.0, no contract needed.",
  },
  {
    title: "Embeddable program finder",
    note: "A framed widget for legal-aid and library sites: verified results, official links, no tracking, your branding around it.",
  },
];

const MODEL = [
  {
    tier: "Sandbox",
    price: "Free",
    note: "Full registry, rate-limited, no SLA. For pilots, prototypes, legal-aid and non-commercial use. Keys issued within 5 working days.",
  },
  {
    tier: "Production",
    price: "By request",
    note: "Volume tiers per endpoint with a freshness SLA and webhooks. Priced on request — published pricing follows the first production contracts, not before.",
  },
  {
    tier: "Self-serve data",
    price: "Free, CC BY 4.0",
    note: "The whole registry is downloadable under CC BY 4.0. If our API terms ever stop fitting you, the data itself has no lock-in.",
  },
];

export default function Business() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        For organizations.
      </h1>
      <p className="mt-5 leading-relaxed text-zinc-300">
        CivicClaim is free forever for individuals. Institutions pay for
        API access, bulk delivery and service guarantees — that is what
        funds the free citizen layer. Individual requests are never sold,
        shared or used for outreach. This page says exactly what the API
        is, who it is for, and how access works; prices are set per
        contract and the published list comes after the first production
        agreements.
      </p>

      {/* Who it is for */}
      <section className="mt-10">
        <h2 className="text-xl font-bold text-zinc-50">Who the API is for</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {AUDIENCES.map((item) => (
            <div key={item.title} className="panel-black rounded-xl p-5">
              <h3 className="text-sm font-semibold text-zinc-100">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{item.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* What's in the API */}
      <section className="mt-12">
        <h2 className="text-xl font-bold text-zinc-50">What&rsquo;s in the API</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {SURFACE.map((item) => (
            <div key={item.title} className="panel-black rounded-xl p-5">
              <h3 className="text-sm font-semibold text-zinc-100">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{item.note}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-zinc-500">
          The read-only open-data endpoints individuals use are already
          live — see{" "}
          <Link href="/data" className="text-cf-cyan underline decoration-dotted underline-offset-4">
            the open data page
          </Link>
          . The institutional tier adds SLAs, webhooks, bulk delivery and
          the embeddable finder.
        </p>
      </section>

      {/* Access model */}
      <section className="mt-12">
        <h2 className="text-xl font-bold text-zinc-50">The access model</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {MODEL.map((m) => (
            <div key={m.tier} className="panel-black rounded-xl p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-100">{m.tier}</h3>
                <span className="text-xs font-medium text-cf-gold">{m.price}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{m.note}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 font-mono text-[11px] leading-relaxed text-zinc-600">
          No pricing numbers are published on this page — none exist yet.
          The mechanics above are the commitment; the numbers follow the
          first production contracts.
        </p>
      </section>

      {/* Access request */}
      <section className="mt-12">
        <h2 className="text-xl font-bold text-zinc-50">Request access</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Tell us who you are and what you would build. Sandbox keys go
          out within 5 working days; production conversations start from
          your use case.
        </p>
        <AccessRequestForm />
      </section>
    </div>
  );
}
