"use client";

// Client side of the cookieless analytics: a tiny `track()` helper used
// by interactive components, plus the router-driven pageview beacon.
// Everything is fire-and-forget with keepalive so navigation or tab
// close never loses an event, and failures are swallowed — analytics
// must never affect the UI.
//
// Privacy contract (mirrors /privacy): no cookies, no localStorage
// ids, no session concept. Each event is an independent aggregate
// fact (event name + route + coarse counts). Nothing user-typed is
// ever sent — for search we log the query LENGTH bucket, never the
// query itself.

type EventMeta = {
  qLen?: number;   // search query length — the query itself stays local
  filters?: number;
  results?: number;
  from?: string;   // previous UI locale
  to?: string;     // new UI locale
  source?: string;
  matches?: number;
  rows?: number;
  context?: string;
};

export type TrackableEvent =
  | "pageview"
  | "search_used"
  | "lang_switch"
  | "claim_dialog_open"
  | "scan_started"
  | "waitlist_submit"
  | "chat_message";

export function track(
  name: TrackableEvent,
  opts?: { route?: string; meta?: EventMeta }
): void {
  try {
    const body = JSON.stringify({
      name,
      route: opts?.route ?? window.location.pathname,
      ...(opts?.meta ? { meta: opts.meta } : {}),
    });
    // sendBeacon first: survives tab close and navigation.
    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        "/api/events",
        new Blob([body], { type: "application/json" })
      );
      return;
    }
    void fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      /* best-effort by design */
    });
  } catch {
    /* never throw from analytics */
  }
}
