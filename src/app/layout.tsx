import type { Metadata, Viewport } from "next";
import { SITE_URL } from "@/lib/site";
import { COUNTRY_TOTAL } from "@/lib/counts";

/**
 * Root layout — deliberately bare: <html> and <body> only. The public site
 * chrome (fonts, stylesheet, header, footer, pageview beacon, AI guide)
 * lives in the `(site)` route group, so standalone routes such as the
 * embeddable `/widget` render without any of it.
 */

export const metadata: Metadata = {
  title: {
    default: "CivicClaim — find out what you're owed under official programs",
    template: "%s | CivicClaim",
  },
  description: `Free navigator of official benefits, compensations, tax credits, refunds and unclaimed money across ${COUNTRY_TOTAL} countries. Every answer carries an official source and a last-checked date. No source — no result.`,
  applicationName: "CivicClaim",
  metadataBase: new URL(SITE_URL),
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "CivicClaim — find out what you're owed under official programs",
    description: `Official benefits, compensations, tax credits, refunds and unclaimed money across ${COUNTRY_TOTAL} countries — with a source and a last-checked date on every answer. Free forever for individuals.`,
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
    description: `Official benefits, compensations, tax credits, refunds and unclaimed money across ${COUNTRY_TOTAL} countries. Free forever for individuals.`,
  },
};

export const viewport: Viewport = {
  themeColor: "#060B18",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
