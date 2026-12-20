import type { Metadata } from "next";
import Link from "next/link";
import { AccessRequestForm } from "./access-form";
import { PROGRAM_TOTAL, COUNTRY_TOTAL } from "@/lib/counts";

/**
 * /business — "For organizations": the commercial layer of CivicClaim —
 * a B2B2C Financial Recovery & RegTech SaaS (Credit Karma model):
 * individuals are free forever; importers/SMBs and enterprises pay for
 * recovery tooling, verified data APIs and SLAs. The access-request
 * form captures pilot/API leads straight into the database.
 * Individual requests are never sold.
 */

export const metadata: Metadata = {
  title: "For organizations — pricing & API",
  description:
    "CivicClaim for business: Recovery Pro ($199/mo) for importers & SMBs — bulk IEEPA tariff-refund and B2B settlement scanning. Enterprise & Fintech API from $1,500/mo — white-label eligibility engine, verified rule webhooks, custom SLA. Individuals are free forever.",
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
    title: "Importers & customs brokers",
    note: "Bulk-scan ACE statements and purchase exports against the $166B+ IEEPA tariff-refund program, duty drawback and B2B class-action settlements — audit-ready claim packets for every match.",
  },
  {
    title: "Legal aid, libraries & social services",
    note: "Embed the verified program finder in your own site: the same data individuals get for free, framed inside your service, always with the official claim link.",
  },
  {
    title: "Compliance teams",
    note: `Real-time verified-rule webhooks across ${COUNTRY_TOTAL} countries: when an official program page changes, your systems know the same day — with the source, quote and check date.`,
  },
];

const TIERS = [
  {
    tier: "Individual & Legal Aid",
    price: "$0",
    period: "forever",
    tag: "Free lane",
    features: [
      "Browser-only eligibility wizard — zero PII stored",
      `Full programs catalog (${PROGRAM_TOTAL} programs, ${COUNTRY_TOTAL} countries)`,
      "CSV scanner & IEEPA calculator, in-browser",
      "Public Directory Index downloads (open data)",
    ],
    cta: "Use it free",
  },
  {
    tier: "Importer & SMB Recovery Pro",
    price: "$199",
    period: "/mo or 10% success-fee pilot",
    tag: "Commercial RegTech",
    features: [
      "Bulk IEEPA tariff-refund scanning (ACE / purchase CSV)",
      "B2B class-action settlement matching, deadline tracking",
      "Duty-drawback candidate screening",
      "Audit-ready claim checklists & CAPE filing support",
      "Priority email support",
    ],
    cta: "Start a pilot",
    highlight: true,
  },
  {
    tier: "Enterprise & Fintech API",
    price: "$1,500+",
    period: "/mo · custom SLA",
    tag: "Institutional",
    features: [
      "White-label embeddable eligibility engine",
      `Real-time verified rule-change webhooks (${COUNTRY_TOTAL} countries)`,
      "Bulk enterprise CSV/ACE IEEPA matching engine",
      "Automated claim-packet generation",
      "Dedicated support & uptime SLA",
    ],
    cta: "Request API key",
  },
];

const SURFACE = [
  {
    title: `Program registry — ${COUNTRY_TOTAL} countries`,
    note: "Every record: official source URL, verification status, last-checked date, plain-language eligibility summary. REST/JSON, read-only.",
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
    title: "Bulk IEEPA matching engine",
    note: "Enterprise CSV/ACE statements matched against the tariff-refund program: statutory interest math, validation-error prevention, deadline tracking per entry.",
  },
  {
    title: "Automated claim packets",
    note: "For every matched program: the evidence checklist, the official filing link, the deadline and the audit trail — generated, versioned and exportable.",
  },
  {
    title: "Embeddable eligibility SDK",
    note: "A white-label widget for banks, payroll and HR platforms: verified results, official links, no tracking, your branding around it.",
  },
];

export default function Business() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        CivicClaim for business.
      </h1>
      <p className="mt-5 leading-relaxed text-zinc-300">
        CivicClaim is a B2B2C Financial Recovery &amp; RegTech platform.
        Individuals never pay — that is the distribution engine. Revenue
        comes from the commercial layer: importers and SMBs recovering
        IEEPA tariff refunds, duty drawback and B2B settlements, and
        enterprises embedding the verified eligibility engine behind their
        own products. Individual requests are never sold, shared or used
        for outreach.
      </p>

      {/* Pricing tiers */}
      <section className="mt-10">
        <h2 className="text-xl font-bold text-zinc-50">Pricing</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {TIERS.map((tier) => (
            <div
              key={tier.tier}
              className={`panel-black relative rounded-xl p-5 ${
                tier.highlight ? "border border-amber-400/40" : ""
              }`}
            >
              {tier.highlight && (
                <span className="absolute -top-2.5 left-4 rounded-full border border-amber-400/50 bg-cf-deep px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                  Most popular
                </span>
              )}
              <p className="text-xs font-semibold uppercase tracking-wide text-cf-teal">
                {tier.tag}
              </p>
              <h3 className="mt-2 text-sm font-semibold text-zinc-100">
                {tier.tier}
              </h3>
              <p className="mt-2">
                <span className="tabular font-mono text-2xl font-bold text-zinc-50">
                  {tier.price}
                </span>{" "}
                <span className="text-xs text-zinc-500">{tier.period}</span>
              </p>
              <ul className="mt-4 space-y-2 text-xs leading-relaxed text-zinc-400">
                {tier.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span
                      className="mt-1 h-1 w-1 shrink-0 rounded-full bg-cf-teal"
                      aria-hidden="true"
                    />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-zinc-500">
          10% success-fee pilots are available instead of the monthly fee
          for qualifying importers — pay only on recovered funds. All
          prices exclude applicable taxes; enterprise contracts are
          custom-quoted with volume tiers.
        </p>
      </section>

      {/* Who it is for */}
      <section className="mt-12">
        <h2 className="text-xl font-bold text-zinc-50">Who it is for</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {AUDIENCES.map((item) => (
            <div key={item.title} className="panel-black rounded-xl p-5">
              <h3 className="text-sm font-semibold text-zinc-100">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{item.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* What's in the commercial API */}
      <section className="mt-12">
        <h2 className="text-xl font-bold text-zinc-50">
          The commercial engine
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {SURFACE.map((item) => (
            <div key={item.title} className="panel-black rounded-xl p-5">
              <h3 className="text-sm font-semibold text-zinc-100">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{item.note}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-zinc-500">
          The free Public Directory Index (program names, countries,
          summaries and official links) stays open for transparency — see{" "}
          <Link href="/data" className="text-cf-cyan underline decoration-dotted underline-offset-4">
            the open data page
          </Link>
          . The commercial engine — bulk matching, claim packets,
          webhooks, SLAs and the embeddable SDK — runs behind API keys
          issued on this page.
        </p>
      </section>

      {/* Access request */}
      <section className="mt-12">
        <h2 className="text-xl font-bold text-zinc-50">
          Request an API key / book a pilot
        </h2>
        <p className="mt-2 text-sm text-zinc-400">
          Tell us who you are and what you would build or recover. Pilot
          conversations start within 2 business days; sandbox keys go out
          immediately after.
        </p>
        <AccessRequestForm />
      </section>
    </div>
  );
}
