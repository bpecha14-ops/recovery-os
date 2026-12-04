// Lightcone Commons grant application — Bohdan Ovchynnikov.
// English-language document (the platform's application language).
// Structure follows the fund's four application sections verbatim.
// v2: ThumbRank removed entirely; Steady repositioned as an early assembled
//     app version (honest stage); timeline corrected to one year, not two.
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, PageNumber, AlignmentType, HeadingLevel, WidthType,
  BorderStyle, ShadingType, ExternalHyperlink,
} = require("docx");
const fs = require("fs");

// ── Palette: DM-1 Deep Cyan (tech/AI) — matches CivicClaim's night-city identity ──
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

// English document: left-aligned, no first-line indent, TNR fonts.
function body(text, opts = {}) {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: 312, after: opts.after ?? 120 },
    children: runsFrom(text),
  });
}

// Inline markup: **bold**, links auto-detected for known domains.
const LINK_DOMAINS = [
  "grantproai.com", "civicclaim.tech",
  "lightconecommons.com", "github.com/bpecha14-ops/recovery-os",
];
function runsFrom(text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  const runs = [];
  for (const part of parts) {
    const bold = part.startsWith("**") && part.endsWith("**");
    const clean = bold ? part.slice(2, -2) : part;
    // split into URL / non-URL chunks
    const chunks = clean.split(/(https?:\/\/[^\s,)]+)/g).filter(Boolean);
    for (const ch of chunks) {
      if (/^https?:\/\//.test(ch)) {
        const short = ch.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
        runs.push(new ExternalHyperlink({
          children: [new TextRun({ text: short, style: "Hyperlink", size: 22 })],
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
    children: [new TextRun({
      text, bold: true, size: 30, color: P.primary,
      font: { ascii: "Georgia", eastAsia: "SimHei" },
    })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 280, after: 120, line: 312 },
    children: [new TextRun({
      text, bold: true, size: 26, color: P.primary,
      font: { ascii: "Georgia", eastAsia: "SimHei" },
    })],
  });
}

// ── Cover (Recipe R1 — Pure Paragraph Left, DM-1 palette, English) ──
// calcTitleLayout: title "GrantPro AI & the Civic Funding Stack" = 37 chars,
// at 40pt English (~11tw/char at pt): 37*11*40/… → width-aware: use estimateTextWidth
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

  // calcCoverSpacing (English label + subtitle + 4 meta lines + footer)
  const SAFETY = 1200;
  const usable = 16838 - SAFETY;
  const titleH = titleLines.length * (titlePt * 23 + 200);
  const contentH = titleH + (12 * 23 + 600) + (9 * 23 + 600) + 4 * (10 * 23 + 100) + 400 + 3 * 300;
  const remaining = Math.max(usable - contentH, 400);
  const bottomSpacing = Math.max(Math.floor(remaining * 0.45), 800);
  const topSpacing = Math.max(Math.floor(remaining * 0.45) - 200, 400);

  const accentLeft = { style: BorderStyle.SINGLE, size: 8, color: P.accent, space: 12 };
  const children = [];
  children.push(new Paragraph({ spacing: { before: topSpacing } }));
  children.push(new Paragraph({
    indent: { left: padL, right: padR }, spacing: { after: 500 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: P.accent, space: 8 } },
    children: [new TextRun({
      text: "L I G H T C O N E   C O M M O N S   —   G R A N T   A P P L I C A T I O N",
      size: 16, color: P.accent, font: { ascii: "Calibri" }, characterSpacing: 20,
    })],
  }));
  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      indent: { left: padL },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({
        text: titleLines[i], size: titleSize, bold: true,
        color: P.titleColor, font: { ascii: "Georgia", eastAsia: "SimHei" },
      })],
    }));
  }
  children.push(new Paragraph({
    indent: { left: padL }, spacing: { after: 800 },
    children: [new TextRun({
      text: config.subtitle, size: 24, color: P.subtitleColor, font: { ascii: "Georgia" },
    })],
  }));
  for (const line of config.metaLines) {
    children.push(new Paragraph({
      indent: { left: padL + 200 }, spacing: { after: 80 },
      border: { left: accentLeft },
      children: [new TextRun({
        text: line, size: 22, color: P.metaColor, font: { ascii: "Georgia" },
      })],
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
    layout: "fixed",
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: "exact" },
      children: [new TableCell({
        shading: { type: ShadingType.CLEAR, fill: P.bg }, borders: noBorders,
        children,
      })],
    })],
  })];
}

// ── Simple horizontal table for the budget ──
function budgetTable(rows) {
  const header = rows[0];
  const dataRows = rows.slice(1);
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
          children: [new Paragraph({ children: [new TextRun({ text: t, bold: true, size: 21, color: P.tableHeaderText })] })],
          shading: { type: ShadingType.CLEAR, fill: P.tableHeaderBg },
          margins: cellMargins,
          width: { size: [26, 14, 60][i], type: WidthType.PERCENTAGE },
        })),
      }),
      ...dataRows.map((r, ri) => new TableRow({
        cantSplit: true,
        children: r.map((t, i) => new TableCell({
          children: [new Paragraph({
            alignment: i === 1 ? AlignmentType.LEFT : AlignmentType.LEFT,
            children: [new TextRun({ text: t, size: 21, color: P.body })],
          })],
          shading: ri % 2 === 0 ? { type: ShadingType.CLEAR, fill: P.surface } : { type: ShadingType.CLEAR, fill: "FFFFFF" },
          margins: cellMargins,
          width: { size: [26, 14, 60][i], type: WidthType.PERCENTAGE },
        })),
      })),
    ],
  });
}

// ══════════════════════════ CONTENT ══════════════════════════
const content = [];

// ── Section 1: What are you working on? ──
content.push(h1("What are you working on?"));

content.push(body("I build funding-intelligence tools that help small applicants stop wasting their time — and, just as often, tell them not to apply at all. The point of everything below is a single honest sentence a funder can act on: this application deserves your evening, that one does not."));

content.push(body("I'm a solo founder in Kropyvnytskyi, Ukraine. Over the past year I've designed, built and shipped two complete production websites — GrantPro AI and CivicClaim OS — and assembled the first working version of a third product, the app Steady, using AI-assisted development: I direct the architecture, requirements, integrations, testing and releases myself; the machine writes code under my control. No team, no investors, no CS degree — a master's in pedagogy and a habit of shipping. Both websites are live and inspectable right now. This application is primarily about the first one, because that's where the funding would go."));

content.push(h2("The problem: information asymmetry in funding"));

content.push(body("Most people who need grants can't tell which opportunities are worth pursuing. Directories tell you where to apply; nobody tells you whether you should. A small nonprofit or an independent researcher spends three weeks on an application that never had a chance, and somewhere an evaluator spends an evening reading it. Dead loss on both sides, in every funding round, everywhere. The people hit hardest are exactly the ones with the least time and least grant-writing experience: grassroots organizations, first-time founders, researchers from countries that don't have native grant-counseling industries."));

content.push(h2("GrantPro AI (https://www.grantproai.com/) — the main ask"));

content.push(body("GrantPro AI is my answer. It is a live, working platform, not a prototype, and it has two layers."));

content.push(body("The bottom layer is a data engine I built alone. It ingests 14 public data sources across the US, UK, EU, Canada, Australia, Japan and international philanthropy through more than 12 automated pipelines: grants.gov and US federal award data, UKRI and UK charity commission data, EU CORDIS and Horizon beneficiary records, Canadian and Australian government portals, philanthropic foundation 990-derived data, and more. It currently covers 46 funding programmes and holds over 500,000 funded-project records in the European layer alone. The pipelines handle the unglamorous parts: sources change schemas, break, move; the engine detects it, adapts, deduplicates, and keeps a historical view of what funded applicants actually looked like — amounts, organization type, country, project themes, success rates by programme. That historical view is the raw material everything else is built on."));

content.push(body("The top layer is four tools that answer the questions a small applicant actually has."));

content.push(body("**Win Check.** A four-factor fit assessment: the user describes their project and organization, the engine matches them against the historical distribution of funded applicants for that specific programme, and returns a verdict — APPLY, STRETCH or SKIP — with the evidence behind it. The point is not to predict the future but to end the guessing: if a programme funded 40 organizations last year and none looked anything like you, that's information you want before you spend three weeks, not after."));

content.push(body("**Red Team Review.** A seven-step proposal workflow paired with adversarial analysis of the draft. One rule matters more than anything else technically: every criticism the AI produces must be anchored to an exact quotation from the applicant's draft. If the reviewer can't cite the specific sentence it is attacking, the objection is discarded. This is my anti-hallucination discipline — the tool is not allowed to invent problems, which means the problems it does raise are real and the applicant can act on every one of them."));

content.push(body("**Compliance Auto-Check.** Extracts requirements directly from solicitation texts — eligibility clauses, deadlines, mandatory attachments, formatting rules — and checks the draft against the actual clauses rather than against a generic checklist."));

content.push(body("**Rejection Rescue.** Takes a rejection (or a draft that failed) and builds a structured resubmission strategy: what likely killed it, which programme fits better, what to change."));

content.push(body("The whole point is honesty. A SKIP verdict costs me a user and saves them a month. You run funding rounds, so you know what weak applications cost on your side of the table; this tool is, among other things, a filter for your own reading queue. I'd rather be the tool people trust because it sometimes tells them no."));

content.push(body("Status, plainly: the product is live and complete, usage so far is organic word of mouth, and I have spent nothing on marketing. I don't yet have usage numbers I'd be proud to print, and I'd rather say that plainly than decorate it."));

content.push(h2("CivicClaim OS (https://civicclaim.tech/) — the public-good sibling"));

content.push(body("CivicClaim OS is a free, open layer of verified rights. It answers the question \u201cwhat am I entitled to, and how do I claim it?\u201d across money, benefits and pensions. The core rule is absolute: no source, no right in the output. Every right has an official quote, verification date and a specific next step. The AI only translates and explains already-verified text; it does not write facts. Eligibility is determined by deterministic rules, not AI."));

content.push(body("It has grown substantially since its first deployment. The project now runs on its own domain (civicclaim.tech) with a live public data layer: **74 verified programs across 28 countries, packaged as 37 structured Rights Packs** (country \u00d7 domain, quarterly-reviewed). Pensions — which started as the roadmap's next layer — **are already live**: 11 pension programs across 10 countries, alongside 61 benefits and 2 housing programs. The full catalog ships as a public, key-free CSV API and an open-source repository (github.com/bpecha14-ops/recovery-os), so every number above is independently checkable, and program counts on the site are computed from the open data files — never hardcoded."));

content.push(body("The reason I treat this as infrastructure rather than a website: the verified registry behind it currently tracks **$186 billion in unclaimed money across 15 markets** — every figure tied to an official registry, including \u00a331.1 billion sitting in lost UK pension pots alone. That is money that already belongs to people who don't know it exists, and the gap is pure information asymmetry — the same failure mode GrantPro attacks on the funding side. The Rights Pack format is what makes the surface expandable beyond money: the same structure of deterministic rules + anchor quotes + named verifier covers **subsidies and tax reliefs, housing benefits, land-plot and property entitlements, family and childcare payments, healthcare cost reimbursement, and disaster compensation** — domains where the people entitled to them are precisely the people least equipped to discover the programs exist. Non-profit tooling of this kind compounds: every pack a local NGO adds becomes a public good every other organization in that country inherits."));

content.push(body("It scales via open Rights Packs with structured rules, anchor quotes, expiration dates and a named local verifier (e.g., a legal clinic). The format is designed for compatibility with existing open systems like OpenFisca, allowing NGOs and diaspora groups to add packages without a programmer. Six rules govern the project: official sources only; deterministic rules decide eligibility; outdated info is hidden automatically; every package is signed by a named verifier; strict boundaries (information only, no legal advice, complex cases routed to free legal aid); and privacy by design — no accounts, eligibility computed in the visitor's browser. Free for citizens, forever; sustainability through institutional APIs and sponsorship."));

content.push(h2("Steady (https://steadyd-83tjvai.runable.site/) — an early version of the app, stated honestly"));

content.push(body("Steady (Steady Tripwire) is the youngest of the three: an initial assembled version of an application — a working early build that proves the concept, and nothing more. It exists because the threat it targets is already here, and I would rather show a raw prototype than describe an idea. I state its stage plainly because that honesty is the point of this whole application: the concept is built and demonstrated; the execution needs the one thing I haven't had — time."));

content.push(body("What the early version already does: it is open-source canary-trap infrastructure that tells a small organization whether an AI agent connected to its inbox follows hidden instructions in emails. The organization confirms a test mailbox, receives 8 harmless trap emails (with visible and hidden instructions, fake IT notices, fake invoices, and a planted fake code to test link leakage), and sees on a dashboard which traps the agent \u201cbit\u201d. Scheduled re-checks detect silent changes: a trap the agent previously ignored suddenly triggers. It uses no LLM calls, making it deterministic and almost free to run. Built for clinics, tenant unions and cooperatives rather than developers. The build already includes a verification-only canary endpoint (no email content stored, IP hashes truncated, logs deleted after 30 days), a public trap library (CC BY), and clearly stated methodological limitations (\u201cno trigger does not prove safety\u201d). Free for small organizations; the sustainability model is a separate commercial layer for micro-businesses (Steady Business) that would cross-subsidize the open infrastructure."));

content.push(body("Why this app, and why now: the threat surface has shifted under everyone's feet. AI-generated spam and phishing read fluently in any language; voice cloning can impersonate a relative or a director well enough to pass a phone call; and a growing class of attacks needs no \u201chack\u201d at all — an autonomous agent, given legitimate access to a mailbox or CRM, simply follows instructions hidden in the messages it reads. Classic cybersecurity answers this with perimeters and pentests priced for companies that have IT departments. A rural clinic, a tenant union, a cooperative has none of that — no security staff, no budget, and usually no idea whether the \u201csmart assistant\u201d they connected last month obeys strangers. Steady is built to give exactly that audience a five-minute, deterministic answer to \u201cdoes it obey strangers?\u201d, plus scheduled re-checks that catch silent regressions when the agent's vendor ships an update. The honest framing of limits — no trigger does not prove safety — is part of the product, not a disclaimer bolted on after. Developing this early version into a full application — voice-clone detection for the person receiving the call, not the server placing it, incoming-communication control, account protection — is the core engineering work the funding would pay for."));

// ── Section 2: What would you do with funding? ──
content.push(h1("What would you do with funding?"));

content.push(body("I'm requesting **$50,000 for 12 months**. The honest summary: it buys my full time, plus the ability to keep everything free for users. Right now the public-good tools get my evenings; paid work gets the daytime."));

content.push(body("Roughly:", { after: 60 }));

content.push(budgetTable([
  ["Line item", "Amount", "What it actually buys"],
  ["Founder runway", "$20,000", "About $1,600/month in Kropyvnytskyi. Modest by any standard, and it converts me from part-time to full-time on this work. I'm not asking to be comfortable; I'm asking to be uninterrupted."],
  ["Power station", "$2,500", "High-capacity backup battery. Ukrainian winters and the grid are what they are; last year's extended blackouts cost me weeks of productive time. This line item is what makes the runway real rather than theoretical."],
  ["Workstation", "$3,000", "An upgrade that lets me run open-source parsers and local AI models locally instead of paying cloud GPU rates — which also lowers Steady's API dependency."],
  ["Hosting & data", "$2,000", "Hosting, databases and backups for the public instances and open repositories."],
  ["AI API costs", "$10,000", "Keeps the tools free for end users: Red Team and compliance analysis for GrantPro (~$500/month at current usage and planned pilot scale), scoring and synthetic-voice APIs for Steady (~$300/month)."],
  ["Pilots, not ads", "$12,500", "Making the work land through evidence rather than marketing (detailed below)."],
]));

content.push(body("", { after: 40 }));
content.push(body("The ~$12,500 for pilots, specifically: onboarding a first cohort of real applicants — researchers, small nonprofits, first-time founders — through GrantPro's full workflow, with stipends for their time, and documenting what actually changes: hours not spent on doomed applications, decisions redirected to fundable programmes, drafts strengthened before submission. Running a first cohort of NGOs on Steady, same logic — stipends for their time, evidence out. Localizing CivicClaim OS into the languages where unclaimed benefits are largest. I don't want to buy users; I want evidence that the tools change outcomes."));

content.push(h2("The 12 months, roughly"));

content.push(body("**First quarter** — pilot cohorts recruited and running; GrantPro engine extended to two more funding domains based on what pilot users ask for. **Second quarter** — pilot results written up honestly (including the failures); Steady Commons pilot with an NGO cohort; CivicClaim localization started. **Third and fourth quarters** — scale what the pilots validated, publish the public dataset documentation, and get the public tools to the point where institutional API interest and the commercial cross-subsidy can carry them. This grant is a bridge, not a subscription."));

content.push(h2("Success criteria I'm willing to be checked against a year from now"));

content.push(body("GrantPro has real cohort-verified evidence that it changes application decisions (I'll define the numbers with the first cohort, not invent them now). Steady has an NGO cohort that actually uses it and says so. CivicClaim OS is live in at least three languages beyond English. And all of it is still free for the people it's for."));

content.push(body("Everything public built with this funding stays free and open. Steady Business remains the self-funding commercial layer of Steady."));

content.push(body("One structural note, since your platform lets funders recommend amounts rather than fixed tiers: **every additional dollar of runway converts one-to-one into full-time months on these projects, not into overhead.** At my cost base, $50,000 buys twelve uninterrupted months; a larger commitment buys proportionally more — deeper funding-programme coverage in GrantPro, more languages and Rights Pack domains in CivicClaim OS, a larger NGO cohort on Steady — and, critically, lets me commit to this full-time on a horizon longer than a single year, which is what dataset-building projects actually need to become self-sustaining. I'd rather state that plainly than pad the request: the work scales with time, and time is the only thing I'm buying."));

// ── Section 3: Who is involved? ──
content.push(h1("Who is involved?"));

content.push(body("Me. Bohdan Ovchynnikov, 34, Kropyvnytskyi, Ukraine. Master's in Pedagogy, Volodymyr Vynnychenko Central Ukrainian State University. I design the systems, direct AI-assisted development, and personally test and release everything: data pipelines, database architecture, authentication, security policies, billing on the commercial products. Two live production websites and one honest early app build is the portfolio; the websites are directly inspectable at the links above, and the early Steady build is public too. I can demo any of them live, walk an evaluator through the data pipelines line by line, and verify identity and ownership any reasonable way. I have no formal advisors and won't invent any — I'd rather say that plainly."));

// ── Section 4: Logistics ──
content.push(h1("Logistical details"));

content.push(body("Stated plainly so nothing surprises anyone later. I'm applying as an individual resident of Ukraine. I cannot register a company (a Ukrainian FOP or otherwise), so support structured as a direct grant to an individual, or via fiscal sponsorship on your side — both work for me; I understand your platform can assess charitable qualification and provide fiscal sponsorship for individuals, and that route is fine."));

content.push(body("Payments: a personal Ukrainian bank account works; so do Wise, PayPal and Payoneer; Stripe doesn't. I can't relocate or attend mandatory in-person events abroad. I'm seeking international funding only, not Ukrainian or Russian sources."));

content.push(body("Context I'd be dishonest to omit: I'm building through a war. Last winter's extended power outages made sustained work genuinely difficult — that is what the power-station line in the budget is. I offer it as operating reality, not as an argument for funding. Evaluate the work; the links are there for exactly that."));

content.push(body("I'm inspired by the idea of creating something truly useful and accessible. I believe that no matter where a person lives, what language they speak, or what their nationality is — everyone should have equal rights."));

content.push(new Paragraph({
  spacing: { before: 200, line: 312 },
  border: { top: { style: BorderStyle.SINGLE, size: 2, color: P.innerLine, space: 8 } },
  children: [new TextRun({
    text: "A note on process: English is not my first language, so I used AI tools for language editing and structure. Every product, architecture decision and number described here is mine and independently verifiable at the links. The application is a living document — I will keep it updated as the work progresses.",
    italics: true, size: 20, color: P.secondary,
  })],
}));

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
    },
  },
  sections: [
    { // Cover — margin 0, exact 16838 wrapper
      properties: {
        page: { size: { width: 11906, height: 16838 }, margin: { top: 0, bottom: 0, left: 0, right: 0 } },
      },
      children: buildCoverR1({
        title: "GrantPro AI and the Civic Funding Stack",
        subtitle: "Funding intelligence that tells small applicants the truth — including when not to apply",
        metaLines: [
          "Applicant: Bohdan Ovchynnikov — solo founder",
          "Kropyvnytskyi, Ukraine",
          "Request: $50,000 over 12 months",
          "December 2026",
        ],
        footerLeft: "GrantPro AI \u00b7 CivicClaim OS \u00b7 Steady",
        footerRight: "lightconecommons.com",
      }),
    },
    { // Body
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1440, bottom: 1440, left: 1701, right: 1417 },
          pageNumbers: { start: 1 },
        },
      },
      headers: {
        default: new Header({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT,
            border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: P.innerLine, space: 4 } },
            children: [new TextRun({ text: "Lightcone Commons application — Bohdan Ovchynnikov", size: 16, color: P.secondary, font: { ascii: "Georgia" } })],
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
  fs.writeFileSync("/home/z/my-project/download/Lightcone_Commons_Application_Bohdan_Ovchynnikov.docx", buf);
  console.log("OK: docx written,", buf.length, "bytes");
});
