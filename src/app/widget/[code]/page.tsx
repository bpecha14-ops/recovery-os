import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WidgetApp } from "@/components/widget/widget-app";
import { buildWidgetData } from "@/lib/widget-data";
import { allowedJurisdictionCodes, jurisdictionByCode } from "@/lib/jurisdictions";

/**
 * /widget/[code] — the same widget pre-rendered for one jurisdiction, so an
 * embed shows the right content on first paint with no client-side switch.
 * Only allowlisted codes are generated; any other code is a 404.
 */

export const dynamicParams = false;

export function generateStaticParams(): Array<{ code: string }> {
  return allowedJurisdictionCodes().map((code) => ({ code }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const j = jurisdictionByCode(code.toUpperCase());
  return {
    // absolute: the root title template would repeat the brand
    title: { absolute: j ? `CivicClaim widget — ${j.name}` : "CivicClaim widget" },
    robots: { index: false, follow: false },
  };
}

export default async function WidgetJurisdictionPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const jurisdiction = jurisdictionByCode(code.toUpperCase());
  if (!jurisdiction) notFound();
  const data = buildWidgetData(jurisdiction.code);
  return (
    <WidgetApp
      jurisdictions={data.jurisdictions}
      programs={data.programs}
      initialCode={jurisdiction.code}
      initialTheme="light"
    />
  );
}
