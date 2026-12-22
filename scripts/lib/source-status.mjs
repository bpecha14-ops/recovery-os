// Pure status logic for the source link checker. No network, no Node APIs
// beyond `node:crypto` / `node:zlib`-free hashing — imported by both
// scripts/check-sources.mjs and the Vitest suite.

import { createHash } from "node:crypto";

/** All statuses a checked link can end up in, in display order. */
export const STATUSES = [
  "ok",
  "redirect",
  "bot-blocked",
  "not-found",
  "client-error",
  "server-error",
  "unreachable",
];

/** A record older than this (days) is flagged stale. */
export const STALE_AFTER_DAYS = 90;

/** Max redirects followed before the chain is reported as-is. */
export const MAX_REDIRECTS = 6;

/** Bytes of a response body read for content hashing. */
export const HASH_BODY_LIMIT = 262144;

/** Normalized characters fed into the content hash. */
export const HASH_TEXT_LIMIT = 20000;

/** Characters of the visible (tag-stripped) text searched for a challenge notice. */
export const VISIBLE_MARKERS_LIMIT = 1000;

/** Characters of the raw body searched for vendor challenge markup. */
export const RAW_MARKERS_LIMIT = 20000;

/**
 * Interstitial pages that a WAF or bot-protection layer serves with HTTP
 * 200. Treating those as "ok" would be a false status, so they are
 * classified bot-blocked instead. Two places are searched, because the pages
 * differ in what carries the marker: a challenge or verification notice is
 * the page's own visible text, while the vendor's script or iframe markup
 * never shows in tag-stripped text (an Incapsula page can be a bare iframe
 * shell with no visible words at all).
 */
const VISIBLE_CHALLENGE_MARKERS = [
  "just a moment",
  "attention required! | cloudflare",
  "access to this page has been denied",
  "enable javascript and cookies to continue",
  "request unsuccessful. incapsula",
  "incapsula incident id",
  "access denied by rules",
  "unusual activity detected",
  "are you a human",
  "bot verification",
  "one moment, please",
  "please wait while your request is being verified",
];

const RAW_CHALLENGE_MARKERS = [
  "cf-chl",
  "cf_chl_opt",
  "cdn-cgi/challenge-platform",
  "_incapsula_resource",
  "px-captcha",
  "captchadelivery",
  "ak_bmsc=",
  "_abck=",
];

/**
 * Classify the outcome of one HTTP request chain.
 *
 * @param {object} r
 * @param {number|null} r.httpStatus  final status code, null when no response
 * @param {number} r.redirects         3xx hops followed before the final response
 * @param {boolean} [r.loop]           redirect limit reached while still on a 3xx
 * @param {string|null} [r.bodyStart]  first visible (tag-stripped) body chars, lower-cased; "" when the body was read and has no visible text, null/undefined when it was not read
 * @param {string|null} [r.rawStart]   first body chars as served, lower-cased (markup included)
 * @param {Error|null} [r.error]       transport error (timeout, DNS, TLS, reset)
 * @returns {{status: string, reason: string|null}}
 */
export function classifyRequest({ httpStatus, redirects, loop, bodyStart, rawStart, error }) {
  if (error) return { status: "unreachable", reason: reasonForError(error) };
  if (!Number.isFinite(httpStatus)) {
    return { status: "unreachable", reason: "no-response" };
  }
  if (httpStatus < 200) {
    // a 1xx as the final response: no page was fetched
    return { status: "unreachable", reason: `http-${httpStatus}` };
  }
  if (httpStatus >= 300 && httpStatus < 400) {
    return { status: "redirect", reason: loop ? "redirect-limit" : "open-redirect" };
  }
  if (httpStatus === 403 || httpStatus === 429) {
    return { status: "bot-blocked", reason: `http-${httpStatus}` };
  }
  if (httpStatus === 404 || httpStatus === 410) {
    return { status: "not-found", reason: `http-${httpStatus}` };
  }
  if (httpStatus >= 500) return { status: "server-error", reason: `http-${httpStatus}` };
  if (httpStatus >= 400) return { status: "client-error", reason: `http-${httpStatus}` };
  const raw = rawStart ?? "";
  if (RAW_CHALLENGE_MARKERS.some((m) => raw.includes(m))) {
    return { status: "bot-blocked", reason: "challenge-page" };
  }
  const visible = bodyStart ?? "";
  if (VISIBLE_CHALLENGE_MARKERS.some((m) => visible.includes(m))) {
    return { status: "bot-blocked", reason: "challenge-page" };
  }
  if (bodyStart === "") {
    // 2xx with no readable page: nothing was fetched that could be checked
    return { status: "unreachable", reason: "empty-page" };
  }
  return { status: redirects > 0 ? "redirect" : "ok", reason: redirects > 0 ? `redirect-${redirects}` : null };
}

/** Map a transport error to a short reason. */
export function reasonForError(error) {
  const name = error?.name ?? "";
  const code = error?.cause?.code ?? error?.code ?? "";
  if (name === "AbortError" || name === "TimeoutError") {
    return "timeout";
  }
  if (code === "UND_ERR_CONNECT_TIMEOUT" || code === "ETIMEDOUT" || code === "UND_ERR_HEADERS_TIMEOUT") {
    return "timeout";
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN" || code === "EDNS_FAIL" || code === "UND_ERR_RESOLVER") {
    return "dns";
  }
  if (
    code.startsWith("ERR_TLS") || code.startsWith("CERT_") || code.startsWith("ERR_SSL") ||
    code === "EPROTO" || code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" || code === "DEPTH_ZERO_SELF_SIGNED_CERT"
  ) {
    return "tls";
  }
  if (code === "ECONNREFUSED") return "refused";
  if (code === "ECONNRESET" || code === "UND_ERR_SOCKET" || code === "EPIPE") return "reset";
  if (code === "ERR_INVALID_URL" || code === "ERR_INVALID_REDIRECT") return "invalid-url";
  if (error?.name === "BodyTimeoutError" || code === "BODY_TIMEOUT") return "timeout";
  return "error";
}

/** Turn raw HTML into stable text so cosmetic changes do not flip the hash. */
export function normalizeBodyText(raw) {
  return raw
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<template\b[\s\S]*?<\/template>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/\s+/g, " ")
    .trim();
}

/** SHA-256 of the normalized, length-capped body text. */
export function hashBody(raw) {
  const text = normalizeBodyText(String(raw)).slice(0, HASH_TEXT_LIMIT);
  if (!text) return null;
  return createHash("sha256").update(text).digest("hex");
}

/** Whole days between an ISO date and `now`. */
export function daysSince(isoDate, now = new Date()) {
  const t = Date.parse(isoDate);
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / 86_400_000);
}

export function isStale(checkedAt, now = new Date()) {
  const d = daysSince(checkedAt, now);
  return d !== null && d > STALE_AFTER_DAYS;
}

/**
 * Aggregate checked entries into the counts the /health page and the
 * workflow summary print. Pure: same entries + same clock, same numbers.
 */
export function summarize(entries, now = new Date()) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const emptyKind = () => ({ total: 0, ...Object.fromEntries(STATUSES.map((s) => [s, 0])) });
  const byKind = {};
  let changedHashes = 0;
  let stale = 0;
  let withCheckDate = 0;
  for (const e of entries) {
    byStatus[e.status] = (byStatus[e.status] ?? 0) + 1;
    const kind = (byKind[e.kind] ??= emptyKind());
    kind.total += 1;
    kind[e.status] = (kind[e.status] ?? 0) + 1;
    if (e.hashChanged) changedHashes += 1;
    if (e.checkedAt) {
      withCheckDate += 1;
      if (isStale(e.checkedAt, now)) stale += 1;
    }
  }
  return {
    total: entries.length,
    reachable: byStatus.ok + byStatus.redirect,
    ok: byStatus.ok,
    redirect: byStatus.redirect,
    botBlocked: byStatus["bot-blocked"],
    notFound: byStatus["not-found"],
    clientError: byStatus["client-error"],
    serverError: byStatus["server-error"],
    broken: byStatus["not-found"] + byStatus["server-error"],
    unreachable: byStatus.unreachable,
    changedHashes,
    stale,
    withCheckDate,
    byStatus,
    byKind,
  };
}
