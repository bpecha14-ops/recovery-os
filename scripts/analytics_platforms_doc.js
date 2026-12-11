// CivicClaim — Analytics & Promotion Platforms Playbook (Dec 2026).
// English-language working document. Structure: R1 cover (DM-1 palette,
// same identity family as the Visibility Kit) → TOC → body.
// Body per common-rules: EN doc, TNR/Georgia fonts, left-aligned, no indent.
"use strict";
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, PageNumber, AlignmentType, HeadingLevel, WidthType,
  BorderStyle, ShadingType, TableOfContents, PageBreak, SectionType,
  NumberFormat, TableLayoutType, ExternalHyperlink,
} = require("docx");
const fs = require("fs");

// ── Palette: DM-1 Deep Cyan (CivicClaim identity) ──
const P = {
  bg: "162235", titleColor: "FFFFFF", subtitleColor: "B0B8C0",
  metaColor: "90989F", footerColor: "687078", accent: "37DCF2",
  tableHeaderBg: "1B6B7A", tableHeaderText: "FFFFFF",
  innerLine: "C8DDE2", surface: "EDF3F5",
  primary: "0A1628", body: "000000", secondary: "5A6575",
};

const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

// ── Text helpers (EN: left-aligned, no first-line indent) ──
function body(text, opts = {}) {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: 312, after: opts.after ?? 120 },
    children: runsFrom(text),
  });
}
function note(text) {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: 312, after: 120 },
    indent: { left: 240 },
    border: { left: { style: BorderStyle.SINGLE, size: 8, color: P.accent, space: 10 } },
    children: runsFrom(text),
  });
}

// Inline markup: **bold**, links for known domains.
const LINK_DOMAINS = ["civicclaim.tech", "github.com/bpecha14-ops", "plausible.io", "umami.is"];
function runsFrom(text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  const runs = [];
  for (const part of parts) {
    const bold = part.startsWith("**") && part.endsWith("**");
    const clean = bold ? part.slice(2, -2) : part;
    const chunks = clean.split(/(https?:\/\/[^\s,)]+)/g).filter(Boolean);
    for (const ch of chunks) {
      if (/^https?:\/\//.test(ch) && LINK_DOMAINS.some(d => ch.includes(d))) {
        runs.push(new ExternalHyperlink({
          children: [new TextRun({ text: ch.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), style: "Hyperlink", size: 22 })],
          link: ch,
        }));
      } else {
        runs.push(new TextRun({ text: ch, bold, size: 22, color: P.body }));
      }
    }
  }
  return runs.length ? runs : [new TextRun({ text: "", size: 22 })];
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 400, after: 160, line: 312 },
    children: [new TextRun({ text, bold: true, size: 30, color: P.primary, font: { ascii: "Georgia", eastAsia: "SimHei" } })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 280, after: 120, line: 312 },
    children: [new TextRun({ text, bold: true, size: 26, color: P.primary, font: { ascii: "Georgia", eastAsia: "SimHei" } })],
  });
}

// ── Cover R1 (design-system recipe, EN width estimation) ──
function estimateTextWidth(text, pt) {
  let w = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    const isCJK = code >= 0x4E00 && code <= 0x9FFF;
    w += isCJK ? pt * 20 : pt * 11;
  }
  return w;
}
function splitTitleLines(title, maxW, pt) {
  const words = title.split(" ");
  const lines = []; let cur = "";
  for (const wd of words) {
    const probe = cur ? cur + " " + wd : wd;
    if (estimateTextWidth(probe, pt) > maxW && cur) { lines.push(cur); cur = wd; }
    else cur = probe;
  }
  if (cur) lines.push(cur);
  if (lines.length > 1 && lines[lines.length - 1].split(" ").length === 1) {
    const last = lines.pop();
    lines[lines.length - 1] += " " + last;
  }
  return lines;
}
function calcTitleLayout(title, maxWidthTwips, preferredPt = 40, minPt = 24) {
  let pt = preferredPt, lines;
  while (pt >= minPt) {
    lines = splitTitleLines(title, maxWidthTwips, pt);
    if (lines.length <= 3) break;
    pt -= 2;
  }
  return { titlePt: pt, titleLines: lines };
}
function buildCoverR1(config) {
  const padL = 1200, padR = 800;
  const availableWidth = 11906 - padL - padR - 300;
  const { titlePt, titleLines } = calcTitleLayout(config.title, availableWidth, 40, 24);
  const titleSize = titlePt * 2;

  const SAFETY = 1200;
  const usable = 16838 - SAFETY;
  const titleH = titleLines.length * (titlePt * 23 + 200);
  const contentH = titleH + (12 * 23 + 600) + (9 * 23 + 600) + config.metaLines.length * (10 * 23 + 100) + 400 + 3 * 300;
  const remaining = Math.max(usable - contentH, 400);
  const bottomSpacing = Math.max(Math.floor(remaining * 0.45), 800);
  const topSpacing = Math.max(Math.floor(remaining * 0.45) - 200, 400);

  const accentLeft = { style: BorderStyle.SINGLE, size: 8, color: P.accent, space: 12 };
  const children = [];
  children.push(new Paragraph({ spacing: { before: topSpacing } }));
  children.push(new Paragraph({
    indent: { left: padL, right: padR }, spacing: { after: 500 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: P.accent, space: 8 } },
    children: [new TextRun({ text: config.englishLabel, size: 16, color: P.accent, font: { ascii: "Calibri" }, characterSpacing: 20 })],
  }));
  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      indent: { left: padL },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: titleLines[i], size: titleSize, bold: true, color: P.titleColor, font: { ascii: "Georgia", eastAsia: "SimHei" } })],
    }));
  }
  children.push(new Paragraph({
    indent: { left: padL }, spacing: { after: 800 },
    children: [new TextRun({ text: config.subtitle, size: 24, color: P.subtitleColor, font: { ascii: "Georgia" } })],
  }));
  for (const line of config.metaLines) {
    children.push(new Paragraph({
      indent: { left: padL + 200 }, spacing: { after: 80 },
      border: { left: accentLeft },
      children: [new TextRun({ text: line, size: 22, color: P.metaColor, font: { ascii: "Georgia" } })],
    }));
  }
  children.push(new Paragraph({ spacing: { before: bottomSpacing } }));
  children.push(new Paragraph({
    indent: { left: padL, right: padR },
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: P.accent, space: 8 } },
    spacing: { before: 200 },
    children: [
      new TextRun({ text: config.footerLeft, size: 16, color: P.footerColor, font: { ascii: "Arial" } }),
      new TextRun({ text: "                                        " }),
      new TextRun({ text: config.footerRight, size: 16, color: P.footerColor, font: { ascii: "Arial" } }),
    ],
  }));
  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: "exact" },
      children: [new TableCell({ shading: { type: ShadingType.CLEAR, fill: P.bg }, borders: noBorders, children })],
    })],
  })];
}

// ── Data table builder ──
function dataTable(header, rows, widths) {
  const cellMargins = { top: 60, bottom: 60, left: 120, right: 120 };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 2, color: P.tableHeaderBg },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: P.tableHeaderBg },
      left: NB, right: NB,
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "D0D0D0" },
      insideVertical: NB,
    },
    rows: [
      new TableRow({
        tableHeader: true, cantSplit: true,
        children: header.map((t, i) => new TableCell({
          children: [new Paragraph({ children: [new TextRun({ text: t, bold: true, size: 20, color: P.tableHeaderText })] })],
          shading: { type: ShadingType.CLEAR, fill: P.tableHeaderBg },
          margins: cellMargins,
          width: { size: widths[i], type: WidthType.PERCENTAGE },
        })),
      }),
      ...rows.map((r, ri) => new TableRow({
        cantSplit: true,
        children: r.map((t, i) => new TableCell({
          children: [new Paragraph({ spacing: { line: 276 }, children: runsFrom(t) })],
          shading: ri % 2 === 0 ? { type: ShadingType.CLEAR, fill: P.surface } : { type: ShadingType.CLEAR, fill: "FFFFFF" },
          margins: cellMargins,
          width: { size: widths[i], type: WidthType.PERCENTAGE },
        })),
      })),
    ],
  });
}
function tableTitle(text) {
  return new Paragraph({
    keepNext: true, spacing: { before: 160, after: 80 },
    children: [new TextRun({ text, bold: true, size: 21, color: P.primary })],
  });
}

// ══════════════════════════ CONTENT ══════════════════════════
const content = [];

// ── 1. Summary ──
content.push(h1("1. Summary — What This Document Answers"));
content.push(body("Two questions from the CivicClaim side, answered in two halves. First: **how to track how people actually use the site** — visits, registrations, which tools get used. The answer is now implemented in the codebase, not just described: a cookieless analytics layer committed alongside this document, consistent with the privacy page's public promise (\u201Ccookieless, aggregate-only, no cross-site tracking\u201D). Section 2 documents exactly what was built, where every counter lives, and how to read the dashboard."));
content.push(body("Second: **which platforms promote the site on the internet in general** — free and paid. The short version: the best free placements for CivicClaim are the ones whose audience matches a benefits-and-unclaimed-money service (civic-tech directories, Product Hunt's Charity & Giving, GitHub awesome-lists, legal-aid resource lists); the best paid ones are general startup directories at one-time prices (BetaList $39, StartupBase Premium $39, Uneed $14.99); and the single biggest channel — bigger than every paid option combined — is Google Ad Grants ($10,000/month of free search ads for registered non-profits), with Microsoft's smaller sibling at $3,000/month."));
content.push(body("An honest word about the example in the request: **Toolify ($99 one-time, no free tier, DR~72) is an AI-tool catalog, and CivicClaim is not an AI tool.** Its audience searches for AI tools, not for unclaimed money; a listing there buys a category mismatch and near-zero qualified traffic. The verdict is not \u201Cbad platform\u201D — it is \u201Cwrong audience for this product.\u201D Toolify belongs on GrantPro AI's track when that launches, not CivicClaim's. Section 4 gives the full mapping: which platform, which price, which product it serves."));

// ── 2. Analytics ──
content.push(h1("2. Usage Tracking — Implemented in the Codebase"));
content.push(body("The site already had two server-side counters (waitlist entries and anonymous scan counters in SQLite via Prisma). This change adds a complete cookieless analytics layer on the same stack, so everything lives in one place — no third-party script, no cookie banner needed, nothing that contradicts the privacy page. Every fact below describes code that is written, type-checked, production-built and smoke-tested."));
content.push(tableTitle("Table 1. What is tracked (all counters aggregate-only)"));
content.push(dataTable(
  ["Event", "Where it fires", "What is stored (and what is NOT)"],
  [
    ["Page views", "Every page, on first render and every route change (client beacon via navigator.sendBeacon, fires once per real view)", "Route path (no query strings), referrer class (direct / search / social / forum / ai / site / other), approximate country from Accept-Language, mobile-or-desktop. No IP stored — truncated before use. No cookies, no visitor id."],
    ["Catalog search", "The programs search on the home page (debounced 800 ms)", "Query LENGTH bucket, filter count, result count. The query text itself never leaves the browser."],
    ["CSV scanner runs", "POST /api/scan (existing endpoint, now also logs an event)", "Rows parsed, matches found — integers only, as before."],
    ["Claim dialog opens", "When a visitor opens any \u201Cstart claim\u201D dialog", "Source label of the dialog (scan:program-name etc.). No email until actual submit."],
    ["Registrations / waitlist", "POST /api/waitlist (both the waitlist form and the claim dialog)", "Count + form source label. The email itself goes to the existing WaitlistEntry table as before — analytics only sees the count."],
    ["AI guide messages", "POST /api/ai-chat", "Count + section context. Message text is not stored in analytics (never was)."],
    ["Open-data downloads", "GET /api/open-data/csv (server-side)", "Download count + row count. The downloader's IP is truncated and not stored."],
    ["Language switches", "The language switcher (server-rendered list)", "From-locale and to-locale codes."],
  ],
  [18, 34, 48],
));
content.push(h2("2.1 How to read the numbers — the /admin dashboard"));
content.push(body("A new private page, **civicclaim.tech/admin**, shows the aggregates: totals, the conversion funnel (pageviews → search used → scan started → claim dialog → registration), top routes and events, referrer-class split (including a dedicated \u201CAI answer engines\u201D row — traffic arriving from ChatGPT, Perplexity, Copilot, Gemini — which is the direct measurement of GEO progress), countries, devices, and a 30-day daily series. Access requires the ADMIN_TOKEN environment variable (set in .env; without it the endpoint fails closed with 401). The token is typed into the page and kept in that browser tab only — never a cookie."));
content.push(body("Retention: raw counter rows auto-expire after 90 days; everything shown is recomputed from the live window. This keeps the database small on serverless SQLite and matches the privacy page's aggregate-only stance."));
content.push(h2("2.2 What this deliberately does NOT track"));
content.push(body("No sessions, no returning-visitor detection, no fingerprinting, no scroll depth, no heatmaps. The privacy page publicly promises \u201Cno cross-site tracking, no fingerprinting, no session recording\u201D — the implementation keeps that promise exactly. If deeper behavioral analysis is ever needed, the right move is a privacy-first external tool (section 2.3), not more server-side collection."));
content.push(h2("2.3 External analytics — if more than counters are ever needed"));
content.push(dataTable(
  ["Tool", "Price", "Fit for CivicClaim"],
  [
    ["**Umami Cloud**", "Free up to 100K events/month; $20/mo beyond; self-host free", "The natural upgrade: cookieless by design, EU-hosted, open source. The free tier covers CivicClaim's traffic for a long time; the current built-in layer already covers the same basics, so this is optional, not required."],
    ["**Plausible**", "From ~$9–19/mo (business plans); 15% non-profit discount on annual business plans", "Same cookieless philosophy, more polished dashboards and public stats pages. Worth it when a public traffic page becomes a credibility asset (open projects publish theirs)."],
    ["Google Analytics 4", "Free", "Not recommended: requires consent banners in the EU, sets cookies by default, and contradicts the privacy page's \u201Cno tracking cookies\u201D promise unless heavily configured."],
  ],
  [16, 30, 54],
));
content.push(note("Decision guidance: run the built-in layer first (it is live the moment this deploys). Add Umami or Plausible only when you find yourself wanting a question the dashboard cannot answer — e.g. campaign-level landing-page comparisons. Both can run alongside the built-in counters without conflict."));

// ── 3. Strategy: how platforms were picked ──
content.push(h1("3. How the Platform List Was Picked"));
content.push(body("CivicClaim's audience is not the generic \u201Cstartup early adopters\u201D crowd, and it is definitely not the \u201CAI tool hunters\u201D crowd. People who need it search for \u201Cunclaimed money\u201D, \u201Clost pension\u201D, \u201Cdoes the state owe me anything\u201D — in Google, in AI assistants, and in communities like r/personalfinance. So platforms were scored on three criteria, in this order: (1) **audience match** — can a person who needs this service plausibly see the listing; (2) **authority** — does the platform's own domain rank and get quoted by AI engines; (3) **cost-efficiency** — one-time listings beat subscriptions, free beats paid at equal match."));
content.push(body("The result is four families, each doing a different job: **general launch directories** (visible proof of existence, dofollow links, cheap one-time prices — for any web product including a non-profit); **civic-tech and NGO networks** (the professional home of exactly this kind of project, where CivicClaim is not an oddity but the category); **community channels** (Reddit, Quora — where the actual audience asks actual questions; covered in depth in the Visibility Kit, summarized here); and **grant channels** (Google Ad Grants, Microsoft Ad Grants — free advertising at a scale no directory can touch, gated on non-profit registration)."));

// ── 4. The directories table ──
content.push(h1("4. The Platform Map — Free First, Paid Where It Pays"));
content.push(tableTitle("Table 2. Free placements (do these first — zero cost, highest match)"));
content.push(dataTable(
  ["Platform", "What it is / how to submit", "Why it earns its place"],
  [
    ["Civic Tech Field Guide (civictech.guide)", "The world's largest civic-tech project collection. Submit via the site's \u201CSubmit Project\u201D form; categorize under open data / citizen services.", "The single best audience match in existence: visitors there are specifically looking for civic-tech tools. Free, permanent, and exactly the kind of source AI engines quote when asked for tools like this."],
    ["Product Hunt — Charity & Giving topic", "The biggest launch stage. Free launch; prepare maker comments and a 60-second demo (a live unclaimed-money check reads perfectly on video). Tue–Thu launch days.", "Massive one-day visibility plus a permanent high-authority page. The Charity & Giving topic puts CivicClaim in front of the right segment of its audience."],
    ["Awesome civic-tech lists on GitHub", "Curated lists (awesome-civic-tech, awesome-public-datasets and neighbors) accept pull requests — a few lines, a link, a one-line description.", "One merged PR = a permanent dofollow link from a high-authority repo, and these lists are exactly what AI engines crawl for tool recommendations in this space."],
    ["Uneed (free queue)", "General product directory, dofollow links. The free queue auto-assigns a launch date 30 days to 5 months out.", "Free permanent listing with real link equity; the wait is the only cost."],
    ["SaaSHub", "Broad product directory with dofollow links; free submission.", "Feeds the third-party descriptions AI answer engines quote; also captures \u201Calternatives to\u201D searches."],
    ["AlternativeTo", "List CivicClaim as a free alternative to paid finders-fee recovery services.", "The \u201Cfree alternative to paid services\u201D comparison is literally the product's pitch; the directory ranks for exactly those searches."],
    ["Legal-aid and NGO resource lists", "LawHelp, consumer-protection portals, pensioner associations keep \u201Cuseful tools\u201D lists. A short honest email offering the CSV API.", "Costs nothing; one such link outranks any directory — and NGO links are the highest-trust citations AI engines can find."],
    ["Launching Next (free tier)", "Long-running launch site, 45,000+ startups featured. Free submission via the public form.", "Free permanent listing with a decent-authority domain; review takes days-to-weeks, which is fine at zero cost."],
    ["BetaPage", "Startup community of 40,000+ innovators; submission via a short pitch.", "Free, established, and its audience explicitly browses for new things to try."],
    ["Hacker News — Show HN", "One post: \u201CShow HN: I mapped $186B of unclaimed money across 28 countries\u201D. Free, single shot.", "The highest-authority launch audience on the internet for a data project; even a modest thread leaves a permanent, heavily-crawled page."],
  ],
  [20, 40, 40],
));
content.push(tableTitle("Table 3. Paid placements (one-time costs, for when a budget exists)"));
content.push(dataTable(
  ["Platform", "Price (verified Dec 2026)", "What you get", "Verdict for CivicClaim"],
  [
    ["BetaList", "$39 one-time (no free tier remains)", "Permanent listing in the long-running early-startups directory; solid domain authority, discovery-minded audience.", "The first paid dollar: launch-stage audience that matches the \u201Cnew project\u201D framing, permanent page, no queue games."],
    ["StartupBase Premium", "$39 (free tier exists: badge listing, 4–5 week wait, nofollow)", "Premium = dofollow link + choose your launch date; the free tier is a nofollow listing in a slow queue.", "Take the free tier by default; pay the $39 only to time a launch or earn the dofollow link."],
    ["Launching Next upgrade", "$99 one-time", "Free submission considered for publication in ~2+ weeks; the $99 upgrade gets review within one business day.", "Only if a specific moment (press push, launch week) needs the date; otherwise the free tier suffices."],
    ["Uneed fast-track", "$14.99 (skip-line $39.99)", "Moves the launch ahead of the free queue; dofollow link retained.", "Cheapest legitimate acceleration on the map — worth it when the free queue date lands badly."],
    ["Directory bundles (Submitator / SubmitWell)", "$29–79 per bundle / from $35 manual", "Automated or manual submission to 40–110 general directories you pick, with live-link proof.", "Efficient way to clear the long tail in one pass — after the top names above are done manually."],
    ["Toolify.ai", "$99 one-time, no free tier (DR~72)", "Permanent AI-tool listing live within 48 hours; strong domain, dofollow.", "Not for CivicClaim — wrong audience (AI-tool hunters, not benefits seekers). Right for GrantPro AI at its launch."],
    ["TheresAnAIForThat (TAAFT)", "$49 basic / $437 newsletter feature", "The largest AI-tool directory; basic is a permanent listing.", "Same verdict as Toolify: GrantPro AI's channel, not CivicClaim's."],
  ],
  [16, 17, 34, 33],
));
content.push(tableTitle("Table 4. Review platforms (free listings, compounding value)"));
content.push(dataTable(
  ["Platform", "How it works", "Note"],
  [
    ["G2", "Free vendor profile (\u201CCreate a Profile\u201D at sell.g2.com); collects user reviews; non-profit software categories exist.", "Reviews here compound into trust signals that both buyers and AI engines read. Requires actual users willing to review — not a day-one action, but worth planting early."],
    ["Capterra", "Free basic listing via the For Vendors page; paid sponsorships optional.", "Same dynamic as G2; the \u201Cfree vs paid recovery services\u201D comparison has a natural home in software-review search results."],
  ],
  [14, 50, 36],
));
content.push(tableTitle("Table 5. The grant channel — bigger than every paid option combined"));
content.push(dataTable(
  ["Program", "What it gives", "Requirement"],
  [
    ["**Google Ad Grants**", "Up to $10,000/month of Google Search ads at no cost — for queries like \u201Cdoes the state owe me money\u201D this is transformative scale.", "Verified non-profit status in a country where the program operates (or fiscal sponsorship through an existing NGO), plus active ad management ($2 max CPC, text ads only)."],
    ["**Microsoft Ad Grants (Ads for Social Impact)**", "$3,000/month of Bing/Microsoft advertising, no cost.", "Same non-profit registration; Microsoft's eligibility page lists recognized-charitable-status criteria."],
    ["Journalist-source platforms (Qwoted, Featured, Source of Sources)", "Free-to-apply platforms where journalists request expert quotes; a cited quote = a permanent press mention with a link.", "Time to answer requests; the founder's data-story angle (\u201Cmapped $186B across 28 countries\u201D) is exactly what journalists request."],
  ],
  [22, 42, 36],
));
content.push(note("**The financial logic, plainly:** the entire paid directory footprint (BetaList + StartupBase premium + Uneed fast-track + a mid-size bundle) costs about $130–180 one-time. Google Ad Grants alone is worth up to $10,000 EVERY month — but only with formal non-profit registration. If there is ever a choice between spending on ads/directories and spending on registration, registration wins by two orders of magnitude."));

// ── 5. Product-to-platform mapping ──
content.push(h1("5. Which Platform Serves Which Product"));
content.push(body("The portfolio has three products at different stages, and the mapping keeps their channels straight — the most common mistake would be spending CivicClaim's budget on AI-tool directories that only serve GrantPro."));
content.push(tableTitle("Table 6. Channel assignment by product"));
content.push(dataTable(
  ["Product", "Primary free channels", "Paid channels when budget exists", "Explicitly skip"],
  [
    ["CivicClaim (live, free, non-profit)", "Civic Tech Field Guide; Product Hunt Charity & Giving; GitHub awesome-lists; legal-aid/NGO lists; Reddit r/unclaimedmoney + r/personalfinance (value-first, disclosed); Quora; Show HN", "BetaList $39; StartupBase $39; Uneed fast-track $14.99; directory bundle $29–79; Google Ad Grants + Microsoft Ad Grants after non-profit registration", "Toolify, TAAFT, Futurepedia and all AI-tool directories (wrong audience)"],
    ["GrantPro AI (pre-launch, commercial)", "Product Hunt at launch; Uneed free queue; SaaSHub; AlternativeTo vs. paid grant databases", "Toolify $99; TAAFT $49; Launching Next $99 upgrade if timed", "Civic-tech directories (wrong category for a commercial product)"],
    ["Steady (early app)", "Show HN when demo-ready; security-community discussions (value-first)", "BetaList $39 at launch", "Everything else until the product is demoable"],
  ],
  [20, 32, 28, 20],
));

// ── 6. Sequencing plan ──
content.push(h1("6. The Order of Operations"));
content.push(body("Everything above collapses into a short sequence. **Week 0 (free, one evening):** submit to the Civic Tech Field Guide; open PRs to two or three awesome-lists; submit to Uneed's free queue, Launching Next free tier, SaaSHub, AlternativeTo, BetaPage. Check the /admin dashboard the day after each push — the referrer-class table shows exactly which directories actually send visitors."));
content.push(body("**Week 1–2 (free, one day):** prepare the Product Hunt launch — demo video (60-second live unclaimed-money check), maker account, first-comment draft, Tue–Thu date. Add the Show HN post the same week or one week after (not the same day — two launch audiences cannibalize each other). **When the first real users exist:** G2 and Capterra profiles so early fans have somewhere to leave reviews. **When non-profit registration is on the table:** the Ad Grants application is worth more than every other item in this document combined — budget the registration effort accordingly."));
content.push(body("**If a small paid budget appears** (a few hundred dollars): BetaList first ($39 — permanent, highest-authority general directory), then the Uneed fast-track ($14.99) if timing matters, then one 40–100 directory bundle to clear the long tail. Stop there: every remaining paid option is either an AI-tool directory (wrong audience) or a subscription that outlives its value."));
content.push(note("Measurement ties this back to section 2: every submission's effect is visible in /admin within a day (the referrer-class split shows traffic by source class, and the top-routes table shows where it landed). A directory that sends nothing after two months is a directory to stop caring about — the data, not intuition, retires channels."));

// ── 7. Sources ──
content.push(h1("7. Sources (verified December 2026)"));
content.push(body("Prices and program terms verified by web search on 2026-12-07. Directory prices change; re-check the platform's own submission page before paying."));
content.push(dataTable(
  ["Fact", "Source"],
  [
    ["Toolify $99 one-time, no free tier, listed within 48 hours", "toolify.ai/zh/Best-AI-Tools?submit=1 (official submit page); corroborated by alldirectories.org and saascity.io reviews, Oct 2026"],
    ["BetaList all submissions paid, ~$39, no free option", "betalist.com/help (\u201CAll submissions are paid. There is no free submission option.\u201D); reddit r/SaaS thread \u201CIs Betalist still free in 2026\u201D"],
    ["StartupBase free tier (badge, 4–5 weeks, nofollow) vs $39 Premium (dofollow, pick date) vs $15 Outrank", "agentlaun.ch launch guide; builtbyindies.com directory profile; startupbase.io/submit"],
    ["Launching Next free submission; $99 upgrade for 1-business-day review", "launchingnext.com/submit (official); corroborated by getlaunchlist.com, Nov 2026"],
    ["Uneed free queue 30 days–5 months; fast-track $14.99; skip-line $39.99", "uneed.best launch guide (as cited in the Visibility Kit, Dec 2026)"],
    ["Google Ad Grants up to $10,000/month, no cost, for eligible non-profits", "google.com/nonprofits/find-solutions/ad-grants; support.google.com/google-ads/answer/57772"],
    ["Microsoft Ad Grants (Ads for Social Impact) $3,000/month", "microsoft.com/en-us/nonprofits/eligibility; doublethedonation.com and gettingattention.org program guides"],
    ["Plausible 15% non-profit discount on annual Business plans; Umami free tier 100K events/month, $20 beyond", "plausible.io/docs/nonprofit-and-education-pricing; umami.is/pricing"],
    ["G2 free vendor profile; Capterra free listing", "sell.g2.com/create-a-profile; capterra.com For Vendors"],
    ["Journalist-source platforms (Qwoted, Featured, Source of Sources) free to apply", "buzzstream.com and presscart.com HARO-alternatives roundups, 2026"],
  ],
  [42, 58],
));

// ══════════════════════════ DOCUMENT ══════════════════════════
const doc = new Document({
  styles: {
    default: {
      document: {
        run: { font: { ascii: "Georgia", eastAsia: "SimSun" }, size: 22, color: "000000" },
        paragraph: { spacing: { line: 312 } },
      },
      heading1: {
        run: { font: { ascii: "Georgia", eastAsia: "SimHei" }, size: 30, bold: true, color: P.primary },
        paragraph: { spacing: { before: 400, after: 160, line: 312 } },
      },
      heading2: {
        run: { font: { ascii: "Georgia", eastAsia: "SimHei" }, size: 26, bold: true, color: P.primary },
        paragraph: { spacing: { before: 280, after: 120, line: 312 } },
      },
    },
  },
  sections: [
    {
      properties: {
        page: { size: { width: 11906, height: 16838 }, margin: { top: 0, bottom: 0, left: 0, right: 0 } },
      },
      children: buildCoverR1({
        title: "Analytics and Promotion Platforms",
        subtitle: "CivicClaim — usage tracking implementation and the platform map for promotion",
        englishLabel: "CIVICCLAIM OPERATIONS PLAYBOOK",
        metaLines: [
          "Part 1 — Usage tracking: implemented, tested, documented",
          "Part 2 — Platform map: free first, paid where it pays",
          "Prices verified December 2026",
        ],
        footerLeft: "civicclaim.tech",
        footerRight: "December 2026",
      }),
    },
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1440, bottom: 1440, left: 1701, right: 1417 },
        },
      },
      headers: {
        default: new Header({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT,
            border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: P.innerLine, space: 4 } },
            children: [new TextRun({ text: "CivicClaim — Analytics and Promotion Platforms", size: 16, color: P.secondary, font: { ascii: "Georgia" } })],
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: P.secondary })],
          })],
        }),
      },
      children: content,
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.mkdirSync("/home/z/my-project/download", { recursive: true });
  fs.writeFileSync("/home/z/my-project/download/CivicClaim_Analytics_and_Platforms.docx", buf);
  console.log("OK: docx written,", buf.length, "bytes");
});
