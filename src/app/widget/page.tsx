import type { Metadata } from "next";
import { WidgetApp } from "@/components/widget/widget-app";
import { buildWidgetData } from "@/lib/widget-data";

/**
 * /widget — the standalone, embeddable eligibility finder. Renders from the
 * bare root layout: no site header, footer, stylesheet, fonts, pageview
 * beacon or AI guide. Accepts `?jurisdiction=<code>` (strictly allowlisted,
 * see src/lib/jurisdictions.ts) and `?theme=dark`. Nothing else is read from
 * the URL and nothing is written to it.
 */

export const metadata: Metadata = {
  // absolute: the root title template would repeat the brand ("… | CivicClaim")
  title: { absolute: "CivicClaim widget" },
  description:
    "Embeddable list of verified official programs with their official source links. No cookies, no tracking, nothing about the visitor in the URL.",
  robots: { index: false, follow: false },
};

export default function WidgetPage() {
  const data = buildWidgetData();
  return (
    <WidgetApp
      jurisdictions={data.jurisdictions}
      programs={data.programs}
      initialCode={null}
      initialTheme="light"
    />
  );
}
