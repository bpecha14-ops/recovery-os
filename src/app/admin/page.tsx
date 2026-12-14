"use client";

// /admin — the private analytics dashboard. Reads /api/stats with the
// ADMIN_TOKEN the operator types once (kept in memory only, never in
// a cookie or localStorage — consistent with the site's no-storage
// stance). Shows the aggregate counters: pageviews by route and
// referrer class, country/device split, the conversion funnel and the
// daily series.
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Stats = {
  window: string;
  totals: {
    pageviews: number;
    events: number;
    rows30d: number;
    scanRuns: number;
    waitlistEntries: number;
  };
  byName: { kind: string; name: string; count: number }[];
  byReferrer: { class: string; count: number }[];
  byCountry: { country: string; count: number }[];
  byDevice: { device: string; count: number }[];
  daily: Record<string, number>;
  funnel: {
    pageviews: number;
    searches: number;
    scans: number;
    claimDialogs: number;
    waitlist: number;
    chatMessages: number;
    csvDownloads: number;
  };
};

const REF_LABELS: Record<string, string> = {
  direct: "Direct",
  search: "Search engines",
  ai: "AI answer engines",
  social: "Social networks",
  forum: "Forums / Q&A",
  site: "Own domain",
  other: "Other sites",
};

function Bars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-3 text-sm">
          <span className="w-40 shrink-0 truncate text-zinc-400" title={r.label}>
            {r.label}
          </span>
          <div className="h-4 flex-1 overflow-hidden rounded bg-white/[0.06]">
            <div
              className="h-full rounded bg-gradient-to-r from-amber-500 to-amber-300"
              style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
            />
          </div>
          <span className="w-14 shrink-0 text-right font-mono text-xs text-amber-200">
            {r.value.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function AdminPage() {
  const [token, setToken] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (t: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stats", {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (res.status === 401) {
        setError("Wrong token. Set ADMIN_TOKEN in the deployment env.");
        setStats(null);
        return;
      }
      if (!res.ok) throw new Error("failed");
      setStats((await res.json()) as Stats);
    } catch {
      setError("Could not load stats — is the database reachable?");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    // One-shot URL-driven init: deferred one frame so the setState
    // calls never run synchronously inside the effect body.
    const id = requestAnimationFrame(() => {
      setToken(hash);
      void load(hash);
    });
    return () => cancelAnimationFrame(id);
  }, [load]);

  const funnelRows = stats
    ? [
        { label: "Pageviews", value: stats.funnel.pageviews },
        { label: "Catalog search used", value: stats.funnel.searches },
        { label: "CSV scan started", value: stats.funnel.scans },
        { label: "Claim dialog opened", value: stats.funnel.claimDialogs },
        { label: "Waitlist / claim signup", value: stats.funnel.waitlist },
        { label: "AI guide messages", value: stats.funnel.chatMessages },
        { label: "Open-data CSV downloads", value: stats.funnel.csvDownloads },
      ].filter((r) => r.value > 0)
    : [];

  const dailyRows = stats
    ? Object.entries(stats.daily)
        .map(([d, v]) => ({ label: d, value: v }))
        .sort((a, b) => a.label.localeCompare(b.label))
        .slice(-30)
    : [];

  return (
    <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <h1 className="text-2xl font-bold text-white">CivicClaim — aggregate stats</h1>
      <p className="mt-2 text-sm text-zinc-500">
        Cookieless counters only (see the privacy page): route, referrer class,
        approximate country, event names. No IPs, no identifiers, no sessions.
      </p>

      {!stats && (
        <form
          className="mt-8 flex max-w-md gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (token.trim()) void load(token.trim());
          }}
        >
          <Input
            type="password"
            placeholder="ADMIN_TOKEN"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="border-amber-400/20 bg-cf-base/60 text-zinc-200"
          />
          <Button
            type="submit"
            disabled={loading || !token.trim()}
            className="bg-gradient-to-b from-amber-200 via-amber-400 to-amber-500 font-semibold text-zinc-950"
          >
            {loading ? "Loading…" : "Open"}
          </Button>
        </form>
      )}

      {error && (
        <p className="mt-4 rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {stats && (
        <div className="mt-10 space-y-10">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: "Pageviews (total)", value: stats.totals.pageviews },
              { label: "UI events (total)", value: stats.totals.events },
              { label: "CSV scans (total)", value: stats.totals.scanRuns },
              { label: "Waitlist entries", value: stats.totals.waitlistEntries },
              { label: "Rows (last 30d)", value: stats.totals.rows30d },
            ].map((c) => (
              <div
                key={c.label}
                className="panel-black rounded-xl p-4"
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-amber-300/70">
                  {c.label}
                </p>
                <p className="tabular mt-1 text-2xl font-bold text-white">
                  {c.value.toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          <section>
            <h2 className="text-lg font-semibold text-zinc-50">
              Conversion funnel ({stats.window})
            </h2>
            <div className="panel-black mt-4 rounded-xl p-5">
              <Bars rows={funnelRows.length ? funnelRows : [{ label: "No data yet", value: 0 }]} />
            </div>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-zinc-50">
              Top routes &amp; events ({stats.window})
            </h2>
            <div className="panel-black mt-4 rounded-xl p-5">
              <Bars
                rows={stats.byName.slice(0, 12).map((r) => ({
                  label: r.kind === "pageview" ? `View: ${r.name}` : `Event: ${r.name}`,
                  value: r.count,
                }))}
              />
            </div>
          </section>

          <div className="grid gap-8 lg:grid-cols-2">
            <section>
              <h2 className="text-lg font-semibold text-zinc-50">Where visitors come from</h2>
              <div className="panel-black mt-4 rounded-xl p-5">
                <Bars
                  rows={stats.byReferrer.map((r) => ({
                    label: REF_LABELS[r.class] ?? r.class,
                    value: r.count,
                  }))}
                />
                <p className="mt-3 text-xs text-zinc-600">
                  The &ldquo;AI answer engines&rdquo; row is the GEO signal —
                  traffic arriving from ChatGPT, Perplexity, Copilot, Gemini.
                </p>
              </div>
            </section>
            <section>
              <h2 className="text-lg font-semibold text-zinc-50">Countries &amp; devices</h2>
              <div className="panel-black mt-4 space-y-4 rounded-xl p-5">
                <Bars
                  rows={stats.byCountry.map((r) => ({
                    label: r.country ?? "unknown",
                    value: r.count,
                  }))}
                />
                <Bars
                  rows={stats.byDevice.map((r) => ({
                    label: r.device ?? "unknown",
                    value: r.count,
                  }))}
                />
              </div>
            </section>
          </div>

          <section>
            <h2 className="text-lg font-semibold text-zinc-50">Daily pageviews (30d)</h2>
            <div className="panel-black mt-4 rounded-xl p-5">
              <Bars rows={dailyRows} />
            </div>
          </section>

          <p className="text-xs text-zinc-600">
            Raw counter rows auto-expire after 90 days; aggregates shown here are
            computed from the live window. Token stays in this tab only.
          </p>
        </div>
      )}
    </main>
  );
}
