"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SITE_URL } from "@/lib/site";
import type { WidgetJurisdiction } from "@/lib/widget-data";

type Theme = "light" | "dark";

/**
 * Embed snippet builder for /embed: pick a jurisdiction (and a theme), see
 * the live widget in a frame, copy the <iframe> markup. The only values that
 * reach the snippet are from the allowlist rendered in the select.
 */
export function EmbedBuilder({ jurisdictions }: { jurisdictions: WidgetJurisdiction[] }) {
  const [code, setCode] = useState(() => {
    const first = jurisdictions.some((j) => j.code === "US")
      ? "US"
      : (jurisdictions[0]?.code ?? "US");
    return first;
  });
  const [theme, setTheme] = useState<Theme>("light");
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
    },
    [],
  );

  const src = `${SITE_URL}/widget/${encodeURIComponent(code)}?theme=${theme}`;
  const snippet = useMemo(
    () =>
      `<iframe src="${src}" title="CivicClaim — verified official programs" width="360" height="520" style="border:0;border-radius:12px" loading="lazy" referrerpolicy="no-referrer"></iframe>`,
    [src],
  );

  const markCopied = () => {
    const frame = requestAnimationFrame(() => setCopied(true));
    resetTimer.current = window.setTimeout(() => {
      cancelAnimationFrame(frame);
      setCopied(false);
    }, 2500);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      markCopied();
    } catch {
      // Clipboard API unavailable (plain http, older browser): select the
      // text so the visitor can copy it with the keyboard.
      const el = document.getElementById("embed-snippet") as HTMLTextAreaElement | null;
      el?.focus();
      el?.select();
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <label className="block text-sm text-zinc-400" htmlFor="embed-jurisdiction">
          Jurisdiction
        </label>
        <select
          id="embed-jurisdiction"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="mt-2 h-10 w-full rounded-lg border border-cf-line bg-cf-raised px-3 text-sm text-zinc-200"
        >
          {jurisdictions.map((j) => (
            <option key={j.code} value={j.code}>
              {j.name} ({j.code}) — {j.programCount}
            </option>
          ))}
        </select>

        <label className="mt-4 block text-sm text-zinc-400" htmlFor="embed-theme">
          Theme
        </label>
        <select
          id="embed-theme"
          value={theme}
          onChange={(e) => setTheme(e.target.value === "dark" ? "dark" : "light")}
          className="mt-2 h-10 w-full rounded-lg border border-cf-line bg-cf-raised px-3 text-sm text-zinc-200"
        >
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>

        <label className="mt-4 block text-sm text-zinc-400" htmlFor="embed-snippet">
          Embed markup
        </label>
        <textarea
          id="embed-snippet"
          readOnly
          value={snippet}
          rows={4}
          spellCheck={false}
          onFocus={(e) => e.currentTarget.select()}
          className="mt-2 w-full resize-y rounded-lg border border-cf-line bg-cf-deep p-3 font-mono text-xs leading-relaxed text-zinc-300"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={copy}
            className="rounded-lg border border-cf-cyan/40 bg-cf-cyan/10 px-4 py-2 text-sm font-medium text-cf-cyan transition-colors hover:bg-cf-cyan/20"
          >
            Copy snippet
          </button>
          <span className="font-mono text-xs text-zinc-500" aria-live="polite">
            {copied ? "Copied to clipboard" : ""}
          </span>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-zinc-500">
          Adjust <code className="font-mono text-zinc-400">width</code> and{" "}
          <code className="font-mono text-zinc-400">height</code> to your layout. The
          widget fills the width it is given.
        </p>
      </div>

      <div>
        <p className="text-sm text-zinc-400">Live preview</p>
        <iframe
          key={`${code}-${theme}`}
          src={`/widget/${encodeURIComponent(code)}?theme=${theme}`}
          title={`CivicClaim widget preview for ${jurisdictions.find((j) => j.code === code)?.name ?? code}`}
          width="100%"
          height="520"
          loading="lazy"
          referrerPolicy="no-referrer"
          className="mt-2 w-full rounded-xl border border-cf-line"
          style={{ background: theme === "dark" ? "#0b1220" : "#ffffff" }}
        />
      </div>
    </div>
  );
}
