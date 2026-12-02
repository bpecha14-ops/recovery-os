"use client";

import { useEffect } from "react";
import Link from "next/link";

/**
 * app-level error boundary — honest crash page. Says what broke (a
 * client-side error in this section), offers a retry that remounts
 * the broken subtree, and a path home. The living backdrop and header
 * stay (they live in the layout, outside this boundary).
 */

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Surface the digest server-side logs can correlate with.
    console.error("client error boundary:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
      <p className="font-mono text-xs tracking-widest text-amber-300/80">
        {error.digest ? `ERROR ${error.digest}` : "ERROR"}
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        Something broke on this page.
      </h1>
      <p className="mt-4 leading-relaxed text-zinc-400">
        A client-side error stopped this section from rendering. Your data
        is safe — the wizard and scanner compute in your browser and keep
        nothing on our side. Try again, or start over from the homepage.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button
          onClick={reset}
          className="btn-shimmer rounded-lg bg-gradient-to-b from-amber-200 via-amber-400 to-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow-[0_0_24px_-8px_rgba(251,191,36,0.7)] transition-all hover:brightness-110"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-lg border border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:border-amber-400/40 hover:text-amber-200"
        >
          Homepage
        </Link>
      </div>
    </div>
  );
}
