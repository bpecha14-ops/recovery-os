import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

/**
 * Aggregate stats for the /admin dashboard. Auth: a shared secret —
 * either the Authorization bearer token or ?key= matching
 * ADMIN_TOKEN. Without ADMIN_TOKEN set, this endpoint refuses to
 * answer (fail-closed) so an unconfigured deployment never leaks
 * aggregate counters.
 *
 * Returns only aggregated counts — never raw rows, never IPs (they
 * were truncated before storage and are not stored at all).
 */

const DAY = 24 * 60 * 60 * 1000;

function authed(req: NextRequest, url: URL): boolean {
  const token = process.env.ADMIN_TOKEN;
  if (!token || token.length < 8) return false; // fail closed
  const bearer = req.headers.get("authorization");
  const key = url.searchParams.get("key");
  return bearer === `Bearer ${token}` || key === token;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  if (!authed(req, url)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await getDb();
    const since = new Date(Date.now() - 30 * DAY);

    const [totalViews, totalEvents, since30] = await Promise.all([
      db.pageEvent.count({ where: { kind: "pageview" } }),
      db.pageEvent.count({ where: { kind: "event" } }),
      db.pageEvent.count({ where: { createdAt: { gte: since } } }),
    ]);

    // Group helpers (Prisma groupBy on SQLite).
    const byName = await db.pageEvent.groupBy({
      by: ["kind", "name"],
      _count: { _all: true },
      where: { createdAt: { gte: since } },
      orderBy: { _count: { name: "desc" } },
      take: 40,
    });

    const byRef = await db.pageEvent.groupBy({
      by: ["refClass"],
      _count: { _all: true },
      where: { kind: "pageview", createdAt: { gte: since } },
    });

    const byCountry = await db.pageEvent.groupBy({
      by: ["country"],
      _count: { _all: true },
      where: { kind: "pageview", createdAt: { gte: since } },
      orderBy: { _count: { country: "desc" } },
      take: 15,
    });

    const byDevice = await db.pageEvent.groupBy({
      by: ["device"],
      _count: { _all: true },
      where: { kind: "pageview", createdAt: { gte: since } },
    });

    // Daily pageview series (last 30 days) for the spark chart.
    const views = await db.pageEvent.findMany({
      where: { kind: "pageview", createdAt: { gte: since } },
      select: { createdAt: true },
    });
    const daily: Record<string, number> = {};
    for (const v of views) {
      const d = v.createdAt.toISOString().slice(0, 10);
      daily[d] = (daily[d] ?? 0) + 1;
    }

    // Core funnel (30 days): how many visitors reached each step.
    const funnel = {
      pageviews: views.length,
      searches: await db.pageEvent.count({
        where: { kind: "event", name: "search_used", createdAt: { gte: since } },
      }),
      scans: await db.pageEvent.count({
        where: { kind: "event", name: "scan_started", createdAt: { gte: since } },
      }),
      claimDialogs: await db.pageEvent.count({
        where: { kind: "event", name: "claim_dialog_open", createdAt: { gte: since } },
      }),
      waitlist: await db.pageEvent.count({
        where: { kind: "event", name: "waitlist_submit", createdAt: { gte: since } },
      }),
      chatMessages: await db.pageEvent.count({
        where: { kind: "event", name: "chat_message", createdAt: { gte: since } },
      }),
      csvDownloads: await db.pageEvent.count({
        where: { kind: "event", name: "csv_download", createdAt: { gte: since } },
      }),
    };

    const scanRuns = await db.scanRun.count();
    const waitlistEntries = await db.waitlistEntry.count();

    return NextResponse.json({
      window: "30 days",
      totals: {
        pageviews: totalViews,
        events: totalEvents,
        rows30d: since30,
        scanRuns,
        waitlistEntries,
      },
      byName: byName.map((g) => ({
        kind: g.kind,
        name: g.name,
        count: g._count._all,
      })),
      byReferrer: byRef
        .filter((g) => g.refClass)
        .map((g) => ({ class: g.refClass, count: g._count._all })),
      byCountry: byCountry
        .filter((g) => g.country)
        .map((g) => ({ country: g.country, count: g._count._all })),
      byDevice: byDevice
        .filter((g) => g.device)
        .map((g) => ({ device: g.device, count: g._count._all })),
      daily,
      funnel,
    });
  } catch (err) {
    console.error("stats failed:", err);
    return NextResponse.json(
      { error: "Stats unavailable (database not initialized?)" },
      { status: 500 }
    );
  }
}
