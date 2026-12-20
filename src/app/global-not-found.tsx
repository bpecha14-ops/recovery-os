import { SiteChrome } from "@/components/civic/site-chrome";
import { NotFoundContent } from "@/components/civic/not-found-content";
import "./site-css";

/**
 * 404 for every unmatched URL. `global-not-found` replaces the root layout
 * and defines its own <html>/<body>, so the public site's 404 keeps its
 * header and footer while the bare root layout (and with it the embeddable
 * /widget's payload) stays free of the site chrome.
 */
export default function GlobalNotFound() {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body>
        <div className="min-h-screen antialiased">
          <SiteChrome>
            <NotFoundContent />
          </SiteChrome>
        </div>
      </body>
    </html>
  );
}
