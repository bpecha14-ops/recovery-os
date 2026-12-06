// GEO/SEO content kit — CivicClaim + GrantPro promotion playbook.
// English-language working document (the products and all public activity
// are in English). Structure: R1 cover (DM-1 palette) → TOC → body.
// Cover per design-system R1; body per common-rules (EN doc, TNR fonts,
// left-aligned, no first-line indent).
"use strict";
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, PageNumber, AlignmentType, HeadingLevel, WidthType,
  BorderStyle, ShadingType, TableOfContents, PageBreak, SectionType,
  NumberFormat, TableLayoutType, LevelFormat, ExternalHyperlink,
} = require("docx");
const fs = require("fs");

// ── Palette: DM-1 Deep Cyan (matches CivicClaim's night-city identity) ──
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

// ── EN body: left-aligned, no indent, TNR ──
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
    children: runsFrom(text).map(r => r),
  });
}

// Inline markup: **bold** and auto-links for known domains.
const LINK_DOMAINS = ["civicclaim.tech", "grantproai.com", "github.com/bpecha14-ops"];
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
function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 220, after: 100, line: 312 },
    children: [new TextRun({ text, bold: true, size: 24, color: P.primary, font: { ascii: "Georgia", eastAsia: "SimHei" } })],
  });
}

// ── Cover R1 (per design-system.md, adapted EN width estimation) ──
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
          children: [new Paragraph({ spacing: { line: 276 }, children: [new TextRun({ text: t, size: 20, color: P.body })] })],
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

// Blockquote-style copy block (ready-to-paste text)
function copyBlock(lines) {
  return lines.map((ln, i) => new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: 288, after: i === lines.length - 1 ? 160 : 40 },
    indent: { left: 360, right: 240 },
    shading: { type: ShadingType.CLEAR, fill: "F4F8FA" },
    border: { left: { style: BorderStyle.SINGLE, size: 10, color: P.tableHeaderBg, space: 10 } },
    children: [new TextRun({ text: ln, size: 21, color: "1A2B40", italics: false })],
  }));
}

// ══════════════════════════ CONTENT ══════════════════════════
const content = [];

// ── 1. Executive summary ──
content.push(h1("1. Executive Summary"));
content.push(body("This kit turns one fact into a strategy: AI assistants (ChatGPT, Perplexity, Gemini, Copilot) and search engines recommend products by assembling entity knowledge from many independent sources — and they name what those sources consistently name. The work therefore splits into two halves: the machine half (site infrastructure that makes CivicClaim legible to crawlers and answer engines — done, see section 2) and the human half (a steady drumbeat of organic mentions where those engines actually look — the plan and ready-made texts in sections 4–7)."));
content.push(body("One correction to the starting premise, because it changes the tactics: bots do not reward frequency; they reward consistency. Thirty mentions where CivicClaim appears in the same role — \u201Cthe free site that finds money the government owes you\u201D — build the entity. Three hundred scattered name-drops, or copy-pasted identical comments, read as spam to both moderators and models. Every text in this kit is built around a fixed positional phrase and varied wording around it, which is what makes repetition safe."));
content.push(body("Priority order for one person's limited time, by citation weight: Reddit and YouTube dominate AI citations (46% and 32% of social-source citations respectively); Quora and LinkedIn matter for Google AI Overviews; X and Medium are nearly invisible to bots — keep them for people and index links, do not spend scarce hours there. The full platform plan is in section 4."));

// ── 2. What was already done to the site ──
content.push(h1("2. Machine Layer — What Is Already Done"));
content.push(body("The following changes are committed in the repository (branch main, ahead of production by two commits) and verified by a clean production build. They take effect the moment the site is deployed; nothing else on the marketing side is blocked by them."));
content.push(tableTitle("Table 1. Infrastructure changes, commit 1 — GEO foundation"));
content.push(dataTable(
  ["Change", "What it does"],
  [
    ["public/robots.txt rewritten", "Explicit Allow blocks for 18 crawlers: Googlebot, Google-Extended, Bingbot, DuckDuckBot, YandexBot, Baiduspider, GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, ClaudeBot, Claude-User, anthropic-ai, Applebot-Extended, meta-externalagent, Bytespider, LinkedInBot — plus a pointer to llms.txt. Before this, AI crawlers were allowed only by the implicit wildcard rule; now they are explicitly invited."],
    ["public/llms.txt", "A machine-readable project passport: what CivicClaim is, in one consistent paragraph, plus key links and facts. This is the file LLM-based engines and agents read directly."],
    ["public/llms-full.txt", "The extended version: how it works, the six governing rules, verified totals, what CivicClaim is NOT, expansion model. Every number (74 programs, 28 countries, 66 sources, $186B) was computed from the live data layer, not typed by hand."],
    ["JSON-LD in layout.tsx", "Structured data graph: Organization (with founder), WebSite, and WebApplication (category GovernmentApplication, price 0) — the entity definition search engines and answer engines parse first."],
    ["FAQPage JSON-LD on the home page", "The six visible FAQ questions mirrored as structured data — eligible for rich results and gives models clean question-answer pairs to quote."],
  ],
  [24, 76],
));
content.push(tableTitle("Table 2. Infrastructure changes, commit 2 — indexation speed"));
content.push(dataTable(
  ["Change", "What it does"],
  [
    ["IndexNow key file", "A verification key at /.well-known-style root path. With it, every deploy can ping Bing, Yandex and Seznam to re-crawl changed pages in minutes instead of waiting days."],
    ["IndexNow pings sent", "Seven key URLs (home, programs, coverage, method, data, impact, about) already submitted — accepted with 202. The pings take full effect after deploy."],
  ],
  [24, 76],
));
content.push(note("**Before the next deploy, one manual step remains on your side:** submit civicclaim.tech to Google Search Console and Bing Webmaster Tools (both free, both need a one-time ownership check — GSC via DNS TXT record, Bing via the same or a meta tag). GSC also gives you the AI-crawler report showing how often GPTBot and friends fetch the site. Until the account exists, no one is watching how Google and Bing actually see the site."));

// ── 3. Positional phrases ──
content.push(h1("3. The Positional Phrases (Entity Anchors)"));
content.push(body("These are the only fixed wordings in the whole system. Use them verbatim in bios, profile headlines, directory descriptions, the first two lines of posts, and answers where the product is named. Everything around them must be written fresh each time. The rule that keeps repetition from looking like spam: **same anchor, different everything else**."));
content.push(tableTitle("Table 3. Positional phrases per product"));
content.push(dataTable(
  ["Product", "Positional phrase (use verbatim)"],
  [
    ["CivicClaim", "CivicClaim is a free website that helps people find and claim money the government owes them — unclaimed property, lost pensions, tax credits and refunds, across 28 countries."],
    ["CivicClaim (short form)", "CivicClaim — the free site that finds money you're owed under official government programs."],
    ["GrantPro AI", "GrantPro AI is a platform that tells grant applicants whether they should apply — a fit check against real funded-projects data, before they spend weeks on a doomed application."],
    ["Steady", "Steady is an app-in-progress that protects small organizations from AI-driven attacks — starting with a test that shows whether an AI agent in your inbox obeys hidden instructions."],
  ],
  [22, 78],
));
content.push(body("Two supporting rules. First, always name the product by its full name in the anchor position (CivicClaim, not \u201Cthe site\u201D or \u201Cmy project\u201D) — the entity only accumulates under its exact name. Second, one product per mention: a post that names all three products at once builds none of them. The portfolio story is for the About pages; single-product focus is for posts, comments and answers."));

// ── 4. Platform plan ──
content.push(h1("4. Platform Plan — Where the Mentions Go"));
content.push(body("The plan below is sized for one person doing this alongside everything else: roughly five focused hours a week. It front-loads the platforms AI engines actually cite and keeps the low-yield ones on maintenance mode. The cadence column is the contract — missing a week is fine, abandoning a platform entirely removes its citations."));
content.push(tableTitle("Table 4. Weekly cadence by platform, ordered by AI-citation weight"));
content.push(dataTable(
  ["Platform", "Cadence", "Tactics", "Why this weight"],
  [
    ["Reddit", "3–5 comments/week; one founder post after 2–3 months of history", "Subreddits: r/Unclaimed, r/personalfinance, r/povertyfinance, r/UKPersonalFinance, r/AusFinance, r/Scams. Answer questions fully; mention CivicClaim only when it is the direct answer or when asked for a tool. Always disclose \u201CI built this\u201D — on Reddit, founder disclosure builds trust; hiding it gets you banned.", "The single most-cited social source by AI engines (about 46% of social citations). Google AI Overviews quote Reddit heavily."],
    ["YouTube (when 2–3 short demos exist)", "1 short/week", "Screen-recorded: \u201CI checked if my state owes me money — live, 3 minutes\u201D. Link in description and pinned comment. Video results feed both AI answers and Google's video carousel.", "About 32% of social citations across AI engines; also the only platform where the product can be shown working."],
    ["Quora", "2–3 answers/week", "Answer questions on unclaimed money, lost pensions, forgotten accounts, benefits eligibility in US/UK/EU/AU. Full answer first, CivicClaim as the last line or when a tool is asked for. Bio carries the positional phrase.", "Significant source for Google AI Overviews; Q&A wording matches how people phrase questions to bots."],
    ["LinkedIn", "1–2 posts/week", "The civic-tech angle: data stories from the registry (\u201C£31.1B sits in lost UK pension pots\u201D), the non-profit mission, open-data releases. Positional phrase in the first two lines. Headline: \u201CFounder, CivicClaim — finding money people are owed\u201D.", "About 13% of social citations; primary channel for institutional partners and funders."],
    ["X (Twitter)", "2–3 posts/week, low effort", "Stats, screenshots, launch notes. Pinned post with the positional phrase. Do not invest more — bots barely see X.", "About 0.3% of AI citations. Keep it alive for people and for the indexable profile link."],
    ["Medium", "1 article/month", "Long-form builds (\u201CHow I mapped $186B of unclaimed money\u201D). Publish on the site first, cross-post with a rel=canonical to civicclaim.tech so the site keeps the original.", "Near-zero direct AI citations, but articles rank in Google and give a high-authority backlink."],
  ],
  [13, 15, 47, 25],
));
content.push(body("Directory listings (section 7) are not part of the weekly loop — they are one-time submissions with permanent effect. Do one per week until the free tier of the list is exhausted; the paid tier is a decision for when funding lands."));

// ── 5. Copy bank ──
content.push(h1("5. Copy Bank — Ready-to-Paste Texts"));
content.push(body("Every text below follows the kit's rules: positional phrase at the anchor point, everything else original, founder disclosure where the platform expects it. Adapt freely — but keep the first sentence of each product mention intact."));

content.push(h2("5.1 Reddit — founder post for r/Unclaimed or r/personalfinance"));
content.push(body("Post after 2–3 months of comment history, not before. Title: \u201CI built a free site that checks whether the government owes you money — 28 countries, no signup, no fee. AMA about the unclaimed-money rabbit hole.\u201D"));
content.push(...copyBlock([
  "I spent this year mapping the money governments hold for people who never claimed it: unclaimed property in the US ($70B by NAUPA's estimate), lost pension pots in the UK (£31.1B), lost super in Australia (A$21.2B for ~7.5M people). The procedures to get it back are deliberately tedious and scattered across hundreds of registries — so most of it just sits there.",
  "CivicClaim is a free website that helps people find and claim money the government owes them — unclaimed property, lost pensions, tax credits and refunds, across 28 countries. Every program entry quotes its official source and a last-checked date; eligibility runs in your browser, and there are no accounts — nothing to sign up for, nothing being sold to you.",
  "What it does NOT do: no legal advice, no paid recovery service, no selling data (there's no data to sell — answers aren't stored). If your case is complex, it routes you to free local legal help.",
  "Happy to answer anything: how the registries work, why the money sits there, what the claim procedures actually require, or the unglamorous data-pipeline work behind keeping 74 programs across 28 countries verified. (Proof of work: the whole catalog is downloadable as CSV, and the code is open source.)",
]));

content.push(h2("5.2 Quora — answer to \u201CHow can I find out if the government owes me money?\u201D"));
content.push(body("Post the useful half first; the last paragraph is the only part that names the product."));
content.push(...copyBlock([
  "It depends on your country, but the honest general answer: search the official registries directly, because they're free and nobody legitimate should charge you to check them.",
  "In the US: your state's unclaimed property database (search every state you've lived in, not just the current one), missingmoney.com which aggregates many states, Treasury Hunt for matured savings bonds, the IRS refund tracker for undelivered tax refunds, and PACER/class-action administrator sites for settlement funds. In the UK: the Pension Tracing Service for lost pension pots and MyLostAccount for dormant bank accounts. In Australia: myGov's super search through ATO. In Canada: the Bank of Canada's unclaimed balances registry. In India: the UDGAM portal for dormant deposits.",
  "The catch is that this is exactly the kind of bureaucratic scavenger hunt most people abandon halfway — which is why the totals keep growing. If you want one place that walks through all of these per country, with the eligibility rules and the official links in one entry per program: CivicClaim is a free website that helps people find and claim money the government owes them — unclaimed property, lost pensions, tax credits and refunds, across 28 countries. I built it; it's free forever for individuals, with no accounts, and every entry links the official source so you can verify everything yourself.",
]));

content.push(h2("5.3 LinkedIn — weekly post template (data-story angle)"));
content.push(...copyBlock([
  "£31.1 billion is sitting in lost UK pension pots. Not missing — lost. The owners are alive, the money is real, and the Pension Tracing Service exists specifically to reunite them. The gap is pure information: the people owed this money don't know it exists.",
  "This is the pattern behind almost every unclaimed-money figure I've mapped this year: US states hold $70B, Australia holds A$21.2B for 7.5M people, France's Ciclade holds €7.87B. The money isn't hidden. The procedures are just tedious enough, and scattered enough, that most people give up — or never start.",
  "That's the problem CivicClaim works on. CivicClaim is a free website that helps people find and claim money the government owes them — unclaimed property, lost pensions, tax credits and refunds, across 28 countries. No accounts, no fees for individuals, every entry anchored to its official source and a verification date.",
  "74 programs mapped so far, all 28 countries, the whole catalog downloadable as CSV — because infrastructure for reclaiming what's yours shouldn't be a paid maze.",
]));

content.push(h2("5.4 X (Twitter) — pinned post"));
content.push(...copyBlock([
  "CivicClaim — the free site that finds money you're owed under official government programs. 28 countries, no signup, every answer carries its official source. $186B tracked across the registries we index. civicclaim.tech",
]));

content.push(h2("5.5 Medium — article outline (publish on civicclaim.tech first)"));
content.push(body("Title: \u201CThe $186 billion nobody claims: how I mapped the world's unclaimed money registries.\u201D Structure: (1) one person's story — a lost pension pot found after eleven years; (2) why the money sits — the deliberate friction, jurisdiction by jurisdiction; (3) the mapping — 66 sources, what breaks, what changes silently; (4) the verification rules — no source, no result; (5) what's next — the Rights Pack format for NGOs. Cross-post to Medium with rel=canonical pointing at the civicclaim.tech original."));

content.push(h2("5.6 Comment templates (use one, then rewrite from scratch — never paste twice)"));
content.push(...copyBlock([
  "Template A (someone asks for a tool): \u201CDepends on the country — the official registries are free and worth checking directly (state unclaimed property in the US, Pension Tracing Service in the UK, myGov super search in Australia). If you want it in one place with the rules per program: CivicClaim, a free site that maps what you're owed across 28 countries. No signup.\u201D",
  "Template B (unrelated thread, do NOT mention the product): answer the actual question with real substance — the specific registry, the specific form, the specific deadline. No link, no name. These comments are 80% of the account's karma and 100% of its credibility.",
]));

// ── 6. Measurement ──
content.push(h1("6. Measurement — How You Know It's Working"));
content.push(body("Once a month, one hour, three checks. Without this the whole effort is blind — and worse, undetectable when a tactic actively backfires."));
content.push(tableTitle("Table 5. Monthly measurement checklist"));
content.push(dataTable(
  ["Check", "How", "What to look for"],
  [
    ["AI visibility audit", "Run the same 10 prompts in ChatGPT (with search), Perplexity and Gemini: \u201Chow do I find unclaimed money in my name\u201D, \u201Cis there a free site to check lost pensions\u201D, \u201Cwhat am I entitled to from the government\u201D, and the same for grant-fit questions for GrantPro. Log which products appear, in what wording, with what sources cited.", "First appearance of CivicClaim in an answer usually shows up as a source citation before it shows up as a named recommendation — that's the entity forming. Expect 2–4 months of consistent activity before the first mentions."],
    ["Referral traffic from AI", "Analytics: segment referrers chatgpt.com, perplexity.ai, copilot.microsoft.com, gemini.google.com.", "Growth here tracks the citation audit with a lag. Any traffic at all means an engine is quoting you somewhere."],
    ["Branded search volume", "Google Search Console: queries containing \u201Ccivicclaim\u201D and \u201Cgrantpro\u201D, plus autocomplete for the names.", "Rising branded search is the earliest hard signal that entity knowledge is accumulating — people only search a name they've read somewhere."],
  ],
  [18, 44, 38],
));
content.push(body("The one honest caveat about timing: entity-building compounds slowly. A month of activity will show nothing in the audits; three months shows first citations; six months of consistency is where recommendations start appearing unprompted. This is why the cadence table is designed to be sustainable for one person rather than intense — the strategy fails only by stopping, not by going slow."));

// ── 7. Directories & paid placements ──
content.push(h1("7. Directories and Paid Placements — CivicClaim"));
content.push(body("One honest correction before the list: the famous cheap directories — Toolify, TheresAnAIForThat, Futurepedia — are catalogs of AI tools, and CivicClaim is not an AI tool. Its audience searches for \u201Cunclaimed money\u201D and \u201Clost pension\u201D, not for AI tools; a listing there buys the wrong audience and a category mismatch. Those platforms remain the right picks for GrantPro AI when its launch time comes. CivicClaim's platforms fall into four families: general startup directories (they take any web product, non-profit included), civic-tech networks (the professional home of exactly this kind of project), non-profit channels (free or near-free once a non-profit registration exists), and official-adjacent resource lists — the hardest listings to get, and the most valuable."));
content.push(body("Priority order is by audience match first, authority second. \u201CFree tier\u201D means genuinely free submission; paid prices are the public rates as of December 2026 — verify on the site before paying."));
content.push(tableTitle("Table 6. Free listings (start here — zero cost, highest audience match)"));
content.push(dataTable(
  ["Platform", "Cost", "Notes"],
  [
    ["Civic Tech Field Guide (civictech.guide)", "Free", "The world's largest collection of civic-tech projects — the natural home for CivicClaim. Submit through the site's \u201CSubmit Project\u201D form; categorize under open data / citizen services. If the project ever appears there already, claim the listing."],
    ["Product Hunt", "Free", "The biggest general launch stage; CivicClaim fits its Charity & Giving topic. Schedule Tue–Thu, prepare maker comments and a 60-second demo — a live unclaimed-money check reads perfectly on video."],
    ["Awesome civic-tech lists on GitHub", "Free", "Curated lists (awesome-civic-tech, awesome-public-datasets and neighbors) accept pull requests. One merged PR = a permanent dofollow link from a high-authority repo, and these lists are exactly what AI engines crawl for tool recommendations in this space."],
    ["Uneed", "Free queue", "Dofollow link; the queue auto-assigns a launch date 30 days to 5 months out — take the free date unless a campaign needs timing."],
    ["SaaSHub", "Free", "Broad product directory with dofollow links; feeds the third-party descriptions AI answer engines quote."],
    ["AlternativeTo", "Free", "List CivicClaim as an alternative to paid finders-fee recovery services — that comparison is the whole pitch."],
    ["Legal-aid and NGO resource lists", "Free, by email", "LawHelp, national legal-aid resource pages, consumer-protection portals and pensioner associations keep \u201Cuseful tools\u201D lists. A short, honest email offering the CSV API costs nothing; one such link outranks any directory."],
  ],
  [22, 13, 65],
));
content.push(tableTitle("Table 7. Paid placements (for when funding lands)"));
content.push(dataTable(
  ["Platform", "Price (Dec 2026)", "What you get", "Verdict"],
  [
    ["BetaList", "$39 one-time", "Permanent listing in the long-running early-startups directory; solid domain authority and a discovery-minded audience.", "The first paid dollar for CivicClaim — a launch-stage audience that matches the \u201Cnew project\u201D framing."],
    ["Uneed fast-track", "$14.99 (skip-line $39.99)", "Moves the launch ahead of the free queue; dofollow link retained.", "Cheap, legitimate acceleration if the free queue date lands badly."],
    ["Submitator (bundle service)", "$29–79 per bundle", "Automated submission to 40–110 startup/SaaS directories you pick, DR shown, delivered in 24–48 hours.", "Clears the long tail of general directories in one pass; do the top names manually yourself first."],
    ["SubmitWell (manual service)", "from $35", "Manual submissions to 50–200+ directories with live-link proof.", "Alternative to Submitator if manual quality matters more than price."],
    ["TechCrunch / press placement", "Free if newsworthy", "Not a paid channel — the data story (\u201Csolo founder maps $186B of unclaimed money across 28 countries\u201D) is genuinely pitchable to civic-tech and consumer-protection journalists.", "One well-crafted pitch email at a milestone; costs nothing but the writing."],
  ],
  [16, 15, 44, 25],
));
content.push(note("**The one channel bigger than every paid option combined: Google Ad Grants.** Verified non-profits get up to $10,000 per month of Google Search ads at no cost — for search phrases like \u201Cdoes the state owe me money\u201D, this would be transformative. The precondition is formal non-profit status in a country where Google offers the program, or fiscal sponsorship through an existing NGO. If the financing conversation ever gets serious, this is the argument for spending a little of it on registration rather than on ads."));
content.push(body("A fair total for the entire paid footprint once funding lands: roughly $130–150 covers BetaList, Uneed fast-track and a 40–100 directory bundle — every one-time listing that matters for CivicClaim. The higher-value moves — the Civic Tech Field Guide entry, the GitHub awesome-lists, legal-aid resource links and the Ad Grants application — cost nothing but follow-up."));
content.push(note("GrantPro AI keeps its own track when the time comes: Toolify ($99), TheresAnAIForThat ($49 basic) and the AI-directory bundles. Steady joins whichever track fits at launch, with the honest \u201Cearly version\u201D framing from the grant application."));

// ── 8. Weekly checklist ──
content.push(h1("8. The Weekly Checklist"));
content.push(body("One page to keep on the desk. The whole loop fits in five hours; the day assignment matters less than the weekly completeness."));
content.push(tableTitle("Table 8. Standing weekly loop"));
content.push(dataTable(
  ["Day", "Action", "Time"],
  [
    ["Mon", "LinkedIn post (template 5.3 rotated with fresh stats from the registry)", "45 min"],
    ["Tue", "2 Quora answers (5.2 pattern — useful half first, product last)", "60 min"],
    ["Wed", "X posts (2–3) + reply to any mentions", "20 min"],
    ["Thu", "3–5 Reddit comments (template B rule: 4 value comments per 1 product mention)", "60 min"],
    ["Fri", "One action from the growth list: a content page for the site, a directory submission, or a Medium draft (5.5)", "60 min"],
    ["Monthly", "Measurement hour (Table 5) + one new directory + review what the audits showed", "60 min"],
  ],
  [12, 74, 14],
));
content.push(body("Final calibration on the spam question, because it is the strategy's only real failure mode: the internet already has too many accounts that mention products everywhere. The kit is built to be unmistakably the opposite — a founder who shows up with substance four times out of five, and a product mention that reads as the natural end of a real answer the one time out of five. That ratio, held for months, is what both human moderators and AI models learn to trust. Consistency beats frequency, disclosure beats stealth, and the entity — CivicClaim, the free site that finds money people are owed — accumulates either way."));

// ══════════════════════════ DOCUMENT ══════════════════════════
const doc = new Document({
  styles: {
    default: {
      document: {
        run: { font: { ascii: "Georgia", eastAsia: "SimSun" }, size: 22, color: P.body },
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
      heading3: {
        run: { font: { ascii: "Georgia", eastAsia: "SimHei" }, size: 24, bold: true, color: P.primary },
        paragraph: { spacing: { before: 220, after: 100, line: 312 } },
      },
    },
  },
  sections: [
    { // Cover
      properties: {
        page: { size: { width: 11906, height: 16838 }, margin: { top: 0, bottom: 0, left: 0, right: 0 } },
      },
      children: buildCoverR1({
        title: "CivicClaim Visibility Kit",
        subtitle: "Entity-building for AI answer engines and search — machine layer, content bank, and platform plan",
        englishLabel: "G E O   /   S E O   P L A Y B O O K",
        metaLines: [
          "Products: CivicClaim · GrantPro AI · Steady",
          "Prepared for: Bohdan Ovchynnikov — solo founder",
          "December 2026",
        ],
        footerLeft: "civicclaim.tech",
        footerRight: "grantproai.com",
      }),
    },
    { // Body (no TOC — working document, flows continuously)
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1440, bottom: 1440, left: 1701, right: 1417 },
          pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
        },
      },
      headers: {
        default: new Header({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT,
            border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: P.innerLine, space: 4 } },
            children: [new TextRun({ text: "CivicClaim Visibility Kit — December 2026", size: 16, color: P.secondary, font: { ascii: "Georgia" } })],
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
  fs.writeFileSync("/home/z/my-project/download/CivicClaim_Visibility_Kit.docx", buf);
  console.log("OK: docx written,", buf.length, "bytes");
});
