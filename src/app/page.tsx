import type { Metadata } from "next";
import { HomeSections } from "@/components/civic/home-sections";
import { en } from "@/lib/i18n/dictionaries/en";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// FAQPage structured data — mirrors the visible FAQ on the page (the
// English dictionary is the source of truth). Rich results in search
// and a cleaner entity picture for AI answer engines.
const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: en.site.home.faq.items.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.a,
    },
  })),
};

/**
 * Home — the promise, a real result, how it works, coverage, open data
 * and the honest FAQ. The global layout provides the ambient background,
 * header, footer and ARIA.
 */
export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        // `</script>` inside any JSON string would break out of the tag —
        // escape `<` so the payload is always inert markup.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <HomeSections />
    </>
  );
}
