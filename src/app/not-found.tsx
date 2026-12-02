import Link from "next/link";

/**
 * /404 — the honest missing page. No cute illustration theater: state
 * plainly what happened, offer the three real destinations (scan,
 * library, coverage), and get out of the way. Rendered inside the
 * global layout, so the living night-LA backdrop and the header stay.
 */

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
      <p className="font-mono text-xs tracking-widest text-amber-300/80">
        404 — NOT FOUND
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        This page does not exist.
      </h1>
      <p className="mt-4 leading-relaxed text-zinc-400">
        The link is broken or the page moved. Nothing was lost — everything
        CivicClaim does lives on three pages:
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          {
            href: "/",
            title: "Free scan",
            body: "Check what money or benefits may be yours — in your browser, no account.",
          },
          {
            href: "/tools",
            title: "Library & wizard",
            body: "Browse every registry we track and check eligibility step by step.",
          },
          {
            href: "/coverage",
            title: "Coverage",
            body: "See the countries, programs and sources behind the numbers.",
          },
        ].map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="panel-black group rounded-2xl p-5 transition-all hover:-translate-y-0.5 hover:border-amber-400/30"
          >
            <p className="text-sm font-semibold text-zinc-100 group-hover:text-amber-200">
              {c.title}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">{c.body}</p>
          </Link>
        ))}
      </div>
      <p className="mt-10 text-sm text-zinc-500">
        Or head straight to the{" "}
        <Link href="/" className="text-amber-300 hover:underline">
          homepage
        </Link>
        .
      </p>
    </div>
  );
}
