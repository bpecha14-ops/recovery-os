import { Toaster } from "@/components/ui/toaster";
import { I18nProvider } from "@/lib/i18n/context";
import { SITE_URL } from "@/lib/site";
import { AmbientBackground } from "@/components/civic/ambient-background";
import { InteractionFX } from "@/components/cursor/interaction-fx";
import { SiteHeader } from "@/components/civic/site-header";
import { SiteFooter } from "@/components/civic/site-footer";
import { AiGuide } from "@/components/recovery/ai-guide";
import { LazyAiAssistant } from "@/components/recovery/lazy-mounts";
import { PageViewTracker } from "@/components/civic/page-view-tracker";
import { PROGRAM_TOTAL, COUNTRY_TOTAL } from "@/lib/counts";

/**
 * The public site chrome — header, footer, living backdrop, the cookieless
 * pageview beacon, the AI guide and the toaster. It is shared by the
 * `(site)` route group and by the root 404 page, so every page that is part
 * of the public site looks the same, while standalone routes such as
 * `/widget` render from the bare root layout with none of this mounted.
 */

// Structured data — the CivicClaim entity for search engines and AI answer
// engines. Kept in sync with public/llms.txt; every number comes from the
// open data layer (never invented here).
const orgJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "CivicClaim",
      url: SITE_URL,
      logo: `${SITE_URL}/logo.svg`,
      description: `B2B2C Financial Recovery & RegTech platform: helps people and businesses discover and claim money they are legally owed under official government programs — unclaimed property, lost pensions, tax credits, refunds, compensation funds and IEEPA tariff refunds — across ${COUNTRY_TOTAL} countries. Free forever for individuals; commercial recovery tooling and API for importers, SMBs and enterprises. Every answer carries an official source and a verification date.`,
      founder: {
        "@type": "Person",
        name: "Bohdan Ovchynnikov",
        jobTitle: "Founder",
      },
      sameAs: ["https://github.com/bpecha14-ops/recovery-os"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "CivicClaim",
      publisher: { "@id": `${SITE_URL}/#organization` },
      inLanguage: "en",
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#webapp`,
      name: "CivicClaim",
      url: SITE_URL,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any (web browser)",
      browserRequirements: "Requires JavaScript",
      description: `B2B2C Financial Recovery & RegTech platform. Free for individuals: anonymous eligibility check computed in the visitor's browser across ${PROGRAM_TOTAL} verified programs in ${COUNTRY_TOTAL} countries, every answer with an official source and last-checked date. Commercial lane for importers & SMBs: in-browser ACE/purchase-CSV audit for the $166B+ U.S. IEEPA tariff refunds (post-SCOTUS, CBP CAPE), duty drawback and B2B class-action settlements with audit-ready claim checklists.`,
      offers: [
        {
          "@type": "Offer",
          name: "Individual & Legal Aid",
          price: "0",
          priceCurrency: "USD",
          description: "Free forever — browser-only, zero PII stored",
        },
        {
          "@type": "Offer",
          name: "Importer & SMB Recovery Pro",
          price: "199",
          priceCurrency: "USD",
          description: "per month, or a 10% success-fee pilot — bulk IEEPA tariff-refund and B2B settlement scanning, audit-ready claim checklists",
        },
        {
          "@type": "Offer",
          name: "Enterprise & Fintech API",
          price: "1500",
          priceCurrency: "USD",
          description: "from $1,500/mo, custom SLA — white-label embeddable eligibility engine, real-time verified rule webhooks",
        },
      ],
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      {/* Escape `<` so no `</script>` sequence can ever break out of the tag. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(orgJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      {/* Living backdrop — shared by every page (aria-hidden). */}
      <AmbientBackground />
      {/* Cursor glow + panel tilt engine (pointer-only, aria-hidden). */}
      <InteractionFX />
      <div className="relative z-10 flex min-h-screen flex-col">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </div>
      {/* Cookieless aggregate pageview beacon (see /privacy). */}
      <PageViewTracker />
      {/* Goldie — the constrained AI guide, available from any page. */}
      <AiGuide />
      <LazyAiAssistant />
      <Toaster />
    </I18nProvider>
  );
}
