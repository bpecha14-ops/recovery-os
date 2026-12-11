import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logEvent, prunePageEvents } from "@/lib/analytics";

/**
 * Cookieless client-event sink. The browser sends pageviews (on first
 * render / route change) and UI events (search used, language changed…).
 * Payloads are whitelisted by the schema; free-form user input is never
 * accepted — only coarse, aggregate-safe values. Responds with 204 so
 * beacon/fetch calls cost nothing.
 */

const EVENT_NAMES = [
  "pageview",
  "search_used",        // the catalog search/filter was used
  "lang_switch",        // interface language changed
  "claim_dialog_open",  // claim/start-claim dialog opened
  "scan_started",       // CSV scan ran in the browser
  "waitlist_submit",    // waitlist/business form submitted
  "chat_message",       // a message was sent to the AI guide
] as const;

const BodySchema = z.object({
  name: z.enum(EVENT_NAMES),
  route: z.string().max(120).optional(),
  meta: z
    .object({
      qLen: z.number().int().min(0).max(200).optional(), // query length, not the query
      filters: z.number().int().min(0).max(50).optional(),
      results: z.number().int().min(0).max(10000).optional(),
      from: z.string().max(8).optional(),  // previous locale code
      to: z.string().max(8).optional(),    // new locale code
      source: z.string().max(80).optional(),
      matches: z.number().int().min(0).max(100000).optional(),
      rows: z.number().int().min(0).max(10000000).optional(),
      context: z.string().max(80).optional(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = BodySchema.safeParse(json);
    if (!parsed.success) {
      return new NextResponse(null, { status: 204 }); // silently drop junk
    }
    const { name, route, meta } = parsed.data;

    const isView = name === "pageview";
    await logEvent(req, {
      kind: isView ? "pageview" : "event",
      name: isView ? route ?? "/" : name,
      route: isView ? undefined : route,
      meta,
    });

    // Opportunistic retention maintenance (~once a day per instance).
    if (Math.random() < 0.01) await prunePageEvents();

    return new NextResponse(null, { status: 204 });
  } catch {
    return new NextResponse(null, { status: 204 }); // never surface errors
  }
}
