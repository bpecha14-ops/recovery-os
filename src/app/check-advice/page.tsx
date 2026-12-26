import type { Metadata } from "next";
import { CheckAdvice } from "@/components/recovery/check-advice";

/**
 * /check-advice — a client-side pilot page. Two independent cards compare
 * advice someone received with the published rates and holding rules; the
 * example person and every default value are fictional.
 */
export const metadata: Metadata = {
  title: "Check advice you received",
  description:
    "Compare advice about Pension Credit with the published weekly rates, and see how long the Bank of Canada holds an unclaimed balance. Fictional example, client-side only.",
  alternates: { canonical: "/check-advice" },
};

export default function CheckAdvicePage() {
  return <CheckAdvice />;
}
