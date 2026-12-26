import { I18nProvider } from "@/lib/i18n/context";
import { SiteHeader } from "@/components/civic/site-header";
import { SiteFooter } from "@/components/civic/site-footer";
import "@/app/site-css";

/**
 * Layout of /check-advice.
 *
 * The page keeps the public header and footer, and nothing else that the
 * site chrome adds: no pageview beacon, no AI guide, no assistant. The
 * page makes no request of its own beyond the document and its static
 * assets, which is what "client-side only" on the page promises.
 */
export default function CheckAdviceLayout({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <div className="relative z-10 flex min-h-screen flex-col">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </div>
    </I18nProvider>
  );
}
