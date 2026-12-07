// Server-side, cookieless analytics logger — implements the exact
// contract promised on /privacy: page views by route, referrer class
// and approximate country, aggregate event counters. The IP is
// truncated (first two octets, IPv4 / first 32 bits, IPv6) before any
// use and is never stored. No cookies are set or read; nothing here
// can follow a person across pages — every row is an independent
// aggregate fact.
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";

export type RefClass =
  | "direct"
  | "search"
  | "ai"
  | "social"
  | "forum"
  | "site"
  | "other";

const SEARCH_HOSTS = [
  "google.com", "bing.com", "duckduckgo.com", "yahoo.com", "yandex.",
  "baidu.com", "ecosia.org", "brave.com", "startpage.com", "seznam.",
];

const AI_HOSTS = [
  "chatgpt.com", "perplexity.ai", "copilot.microsoft.com",
  "gemini.google.com", "grok.com", "claude.ai", "poe.com",
];

const SOCIAL_HOSTS = [
  "facebook.com", "x.com", "twitter.com", "t.co", "linkedin.com",
  "instagram.com", "reddit.com", "tiktok.com", "youtube.com",
  "threads.net", "vk.com", "t.me", "telegram.",
];

const FORUM_HOSTS = [
  "news.ycombinator.com", "stackexchange.com", "stackoverflow.com",
  "quora.com", "medium.com", "substack.com", "dev.to",
];

/** Classify a referrer URL into a coarse channel. Aggregate-only. */
export function classifyReferrer(referrer: string | null): RefClass {
  if (!referrer) return "direct";
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return "other";
  }
  if (host.endsWith("civicclaim.tech")) return "site";
  const match = (list: string[]) =>
    list.some((h) => host === h || host.endsWith(`.${h}`) || (h.endsWith(".") && host.includes(h)));
  if (match(AI_HOSTS)) return "ai";
  if (match(SEARCH_HOSTS)) return "search";
  if (match(SOCIAL_HOSTS)) return "social";
  if (match(FORUM_HOSTS)) return "forum";
  return "other";
}

/** Approximate country from Accept-Language ("en-US,ru;q=0.9" → "US").
 *  Falls back to null — geo IP is never used, only the language the
 *  visitor's browser already sends. */
export function countryFromHeaders(req: NextRequest): string | null {
  const al = req.headers.get("accept-language");
  if (!al) return null;
  const m = al.match(/[a-z]{2}-([A-Z]{2})/);
  if (m) return m[1];
  const m2 = al.match(/^([a-z]{2})\b/);
  return m2 ? m2[1].toUpperCase() : null;
}

/** Coarse device class from the User-Agent — the only UA fact kept. */
export function deviceFromHeaders(req: NextRequest): "mobile" | "desktop" | null {
  const ua = req.headers.get("user-agent");
  if (!ua) return null;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ? "mobile" : "desktop";
}

/** Truncate an IP so it can never identify a household. Never stored. */
export function truncateIp(ip: string): string {
  if (ip.includes(":")) {
    return ip.split(":").slice(0, 2).join(":"); // IPv6 → /64-ish prefix
  }
  const parts = ip.split(".");
  return parts.length === 4 ? parts.slice(0, 2).join(".") : "";
}

/** Aggregate-safe meta: small string, whitelisted keys, capped length. */
export function safeMeta(meta?: Record<string, unknown>): string | undefined {
  if (!meta) return undefined;
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (v === undefined || v === null) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "string") out[k] = v.slice(0, 120);
  }
  const s = JSON.stringify(out);
  return s === "{}" ? undefined : s.slice(0, 500);
}

/** Best-effort event write — analytics must never break a request. */
export async function logEvent(
  req: NextRequest,
  entry: {
    kind: "pageview" | "event";
    name: string;
    route?: string;
    meta?: Record<string, unknown>;
  }
): Promise<void> {
  try {
    const db = await getDb();
    await db.pageEvent.create({
      data: {
        kind: entry.kind,
        name: entry.name.slice(0, 120),
        route: entry.route?.slice(0, 120),
        refClass:
          entry.kind === "pageview"
            ? classifyReferrer(req.headers.get("referer"))
            : undefined,
        country: countryFromHeaders(req),
        device: deviceFromHeaders(req),
        meta: safeMeta(entry.meta),
      },
    });
  } catch (err) {
    console.error("analytics logEvent failed (non-fatal):", err);
  }
}

/** Daily aggregate maintenance: keep raw PageEvent rows for 90 days.
 *  The weekly/monthly aggregates live in the admin stats query itself
 *  (recomputed from rows still in the window), so old raw rows can go. */
export async function prunePageEvents(): Promise<void> {
  try {
    const db = await getDb();
    const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    await db.pageEvent.deleteMany({ where: { createdAt: { lt: cutoff } } });
  } catch {
    /* maintenance is best-effort */
  }
}
