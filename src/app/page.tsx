import type { Metadata } from "next";
import { HomeSections } from "@/components/civic/home-sections";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/**
 * Home — the promise, a real result, how it works, coverage, open data
 * and the honest FAQ. The global layout provides the ambient background,
 * header, footer and ARIA.
 */
export default function Home() {
  return <HomeSections />;
}
