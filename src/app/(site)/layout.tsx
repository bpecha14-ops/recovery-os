import { SiteChrome } from "@/components/civic/site-chrome";
import "../site-css";

/**
 * Layout of the public site (home, catalog, data, tools, docs pages). The
 * root layout stays bare on purpose so standalone routes — the embeddable
 * `/widget` — ship without the site CSS, fonts, header, footer, the
 * pageview beacon or the AI guide.
 */
export default function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen antialiased">
      <SiteChrome>{children}</SiteChrome>
    </div>
  );
}
