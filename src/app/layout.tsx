import type { Metadata, Viewport } from "next";
// Self-hosted fonts (@fontsource): zero network at build time —
// next/font/google would fetch from Google during `next build`, which
// fails in network-restricted deploy runners. IBM Plex Sans/Mono for UI
// and verifiable data, Source Serif 4 for official quotes only.
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource-variable/source-serif-4";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { SITE_URL } from "@/lib/site";
import { I18nProvider } from "@/lib/i18n/context";
import { AmbientBackground } from "@/components/civic/ambient-background";
import { InteractionFX } from "@/components/cursor/interaction-fx";
import { SiteHeader } from "@/components/civic/site-header";
import { SiteFooter } from "@/components/civic/site-footer";
import { AiGuide } from "@/components/recovery/ai-guide";
import { LazyAiAssistant } from "@/components/recovery/lazy-mounts";
import { PageViewTracker } from "@/components/civic/page-view-tracker";
import { PROGRAM_TOTAL, COUNTRY_TOTAL } from "@/lib/counts";

export const metadata: Metadata = {
  title: {
    default: "CivicClaim — find out what you're owed under official programs",
    template: "%s | CivicClaim",
  },
  description:
    `Free navigator of official benefits, compensations, tax credits, refunds and unclaimed money across ${COUNTRY_TOTAL} countries. Every answer carries an official source and a last-checked date. No source — no result.`,
  applicationName: "CivicClaim",
  metadataBase: new URL(SITE_URL),
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "CivicClaim — find out what you're owed under official programs",
    description:
      `Official benefits, compensations, tax credits, refunds and unclaimed money across ${COUNTRY_TOTAL} countries — with a source and a last-checked date on every answer. Free forever for individuals.`,
    url: "/",
    siteName: "CivicClaim",
    type: "website",
    locale: "en_US",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: `CivicClaim — the free navigator of official unclaimed money, benefits and compensations across ${COUNTRY_TOTAL} countries`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "CivicClaim — find out what you're owed under official programs",
    description:
      `Official benefits, compensations, tax credits, refunds and unclaimed money across ${COUNTRY_TOTAL} countries. Free forever for individuals.`,
  },
};

export const viewport: Viewport = {
  themeColor: "#060B18",
};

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
      alternateName: "CivicClaim OS",
      url: SITE_URL,
      logo: `${SITE_URL}/logo.svg`,
      description:
        `B2B2C Financial Recovery & RegTech platform: helps people and businesses discover and claim money they are legally owed under official government programs — unclaimed property, lost pensions, tax credits, refunds, compensation funds and IEEPA tariff refunds — across ${COUNTRY_TOTAL} countries. Free forever for individuals; commercial recovery tooling and API for importers, SMBs and enterprises. Every answer carries an official source and a verification date.`,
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
      description:
        `B2B2C Financial Recovery & RegTech platform. Free for individuals: anonymous eligibility check computed in your browser across ${PROGRAM_TOTAL} verified programs in ${COUNTRY_TOTAL} countries, every answer with an official source and last-checked date. Commercial lane for importers & SMBs: in-browser ACE/purchase-CSV audit for the $166B+ U.S. IEEPA tariff refunds (post-SCOTUS, CBP CAPE), duty drawback and B2B class-action settlements with audit-ready claim checklists.`,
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          // Escape `<` so no `</script>` sequence can ever break out of
          // the tag — the payload stays inert JSON-LD markup.
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(orgJsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <I18nProvider>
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
        </I18nProvider>
        <Toaster />
      </body>
    </html>
  );
}
