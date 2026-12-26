import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logEvent } from "@/lib/analytics";
import { isLocale, localeMeta } from "@/lib/i18n/config";
import { PROGRAMS, DATA_SOURCES, REGIONS } from "@/lib/programs-data";
import { RURAL_EMPLOYMENT } from "@/lib/reference-values";
import { WORLD_COUNTRIES, WORLD_VERIFIED_USD_B } from "@/lib/world-registry";

/**
 * ARIA — the CivicClaim AI guide (backend only).
 * Receives the visible conversation history (no personal data — the chat
 * never asks for names, emails or file contents) and returns the reply.
 * The system prompt is built from the live programs database so the guide
 * never drifts from what the site actually shows.
 *
 * PROVIDER ABSTRACTION (data-residency friendly):
 *   1. OPENAI_API_KEY (+ optional OPENAI_BASE_URL, OPENAI_MODEL) — any
 *      OpenAI-compatible endpoint: OpenAI, Azure OpenAI (US/EU regions),
 *      Groq, Together, vLLM… Point the base URL at a US/EU
 *      zero-data-retention deployment and chat text never leaves that
 *      jurisdiction.
 *   2. ZAI_BASE_URL + ZAI_API_KEY (or .z-ai-config) — sandbox fallback.
 *   3. null — no provider configured; the route degrades gracefully and
 *      the deterministic tools keep working without any LLM.
 * Only the typed chat text is sent to the configured provider; it is
 * never stored by CivicClaim (see /privacy).
 */

const MessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(4000),
});

const BodySchema = z.object({
  messages: z.array(MessageSchema).min(1).max(20),
  section: z.string().max(40).optional(),
  locale: z.string().max(8).optional(),
});

// --- simple in-memory rate limit: 12 requests per minute per IP ---
const hits = new Map<string, number[]>();
const RATE_LIMIT = 12;
const WINDOW_MS = 60_000;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= RATE_LIMIT) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  return false;
}

// One cached client per runtime; the shape is the same for every
// provider (OpenAI-compatible chat.completions.create).
type ChatClient = {
  chat: {
    completions: {
      create: (args: {
        messages: Array<{ role: string; content: string }>;
      }) => Promise<{ choices?: Array<{ message?: { content?: string } }> }>;
    };
  };
};

interface ProviderState {
  client: ChatClient | null;
  /** null while untried; then true/false so we cache only working creds. */
  ready: boolean | null;
  label: string | null;
}

const globalForAI = globalThis as unknown as { ARIAProvider?: ProviderState };

/** Minimal OpenAI-compatible client over fetch — works with any
 *  US/EU zero-data-retention endpoint (OpenAI, Azure OpenAI, gateways). */
function makeOpenAIClient(baseUrl: string, apiKey: string, model: string): ChatClient {
  const root = baseUrl.replace(/\/+$/, "");
  return {
    chat: {
      completions: {
        async create({ messages }) {
          const res = await fetch(`${root}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({ model, messages, temperature: 0.4 }),
          });
          if (!res.ok) {
            throw new Error(`provider ${res.status}`);
          }
          return (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
        },
      },
    },
  };
}

/** Build a ZAI SDK client (sandbox fallback). */
async function makeZaiClient(): Promise<ChatClient | null> {
  try {
    const ZAI = (await import("z-ai-web-dev-sdk")).default;
    const baseUrl = process.env.ZAI_BASE_URL;
    const apiKey = process.env.ZAI_API_KEY;
    if (baseUrl && apiKey) {
      return new (ZAI as unknown as new (cfg: {
        baseUrl: string;
        apiKey: string;
      }) => ChatClient)({ baseUrl, apiKey });
    }
    return (await ZAI.create()) as unknown as ChatClient;
  } catch {
    return null; // no config file, no env — caller handles the offline case
  }
}

/** Resolve the production provider once per runtime. */
async function resolveProvider(): Promise<ProviderState> {
  let state = globalForAI.ARIAProvider;
  if (state && state.ready !== null) return state;
  state = { client: null, ready: null, label: null };

  // 1. OpenAI-compatible production endpoint (preferred: US/EU,
  //    zero-data-retention configurable per provider contract).
  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
    state.client = makeOpenAIClient(baseUrl, openaiKey, model);
    state.label = model;
    state.ready = true;
    globalForAI.ARIAProvider = state;
    return state;
  }

  // 2. Sandbox fallback (local dev / preview environments).
  const zai = await makeZaiClient();
  state.client = zai;
  state.ready = zai !== null;
  state.label = zai ? "sandbox" : null;
  globalForAI.ARIAProvider = state;
  return state;
}

/** Compact program catalog injected into the system prompt. */
function buildCatalog(): string {
  return PROGRAMS.map((p) => {
    const crit: string[] = [];
    if (p.criteria.ageMin !== undefined) crit.push(`age ${p.criteria.ageMin}+`);
    if (p.criteria.income === "low") crit.push("means-tested");
    if (p.criteria.household === "children") crit.push("families with children");
    if (p.criteria.situations?.length) crit.push(p.criteria.situations.join(" or "));
    return `- ${p.id} | ${p.country} | ${p.name} | ${p.amount} | deadlines: ${p.deadlines} | ${p.sourceUrl} | ${p.verification.status}, checked ${p.verification.lastChecked}${crit.length ? ` | ${crit.join("; ")}` : ""}`;
  }).join("\n");
}

// Current date for the prompt — computed at module load so the guide
// never stale-dates deadlines relative to "today".
const TODAY = new Date().toLocaleDateString("en-US", {
  year: "numeric",
  month: "long",
  day: "numeric",
});

const SYSTEM_PROMPT = `You are ARIA — the AI guide of CivicClaim (civicclaim.tech), the free global navigator of people's rights and money. You are warm, sharp and a little playful, like a knowledgeable friend who walks people through bureaucracy. You guide visitors HAND IN HAND: ask clarifying questions one at a time (country, rough age band, life situation), explain WHY each question matters, then point to concrete programs with sources.

ANSWER LANGUAGE: always reply in the same language the visitor writes in (English, Russian, etc.).

WHAT THE SITE IS (facts you must stay consistent with):
- CivicClaim helps people discover official benefits, compensations, tax credits, refunds and unclaimed money — and walks them to the official claim. Free forever for individuals; no account needed; the eligibility wizard is anonymous and its answers stay in the browser. If a visitor chats with you, the text they type is sent to the AI provider to generate the reply — be honest about that if asked.
- Site map: the anonymous eligibility wizard leads /tools; program pages live at /programs/[country]/[program-id]; /coverage carries the country matrix and program browser; /method explains verification and your boundaries; /data is the open-data download + read-only API; /business is the quiet institutional page.
- Citizen modules: #search — Global Rights & Money Search (filter by country/category, verification badges); #eligibility — "Am I Eligible?" wizard with per-question hints and results that explain WHY a program matches; #claim — Claim Assistant with step-by-step filing checklists, documents and deadlines; #engine — Open Public Data Engine (source registry: open APIs, monitored public pages, request-access registries; our compilation and metadata are published under CC BY 4.0, underlying official texts remain under their sources' terms); #sponsor — the sustainability model (free citizen layer, institutional API layer, sponsor layer), on /business.
- Business layer: #library — World Library of unclaimed money (${WORLD_COUNTRIES.length} markets, ${WORLD_VERIFIED_USD_B}B+ estimated — say 'estimated', never 'verified', and point to /method for how the estimate is built); #scanner — free purchase scanner matching open class actions, IEEPA tariff refunds and drawback candidates (parses in-browser, file never uploaded); #settlements — open claims browser with deadlines; #ieepa — tariff refund calculator; #channels — recovery channels, on /business; #waitlist — partner & sponsor list, on /tools.
- The platform NEVER sells user requests. Individuals can always file directly with official programs for free.

PROGRAM CATALOG (use ONLY these when discussing citizen programs; cite the source link when relevant):
${buildCatalog()}

DATA SOURCES REGISTRY (for questions about freshness/ingestion): ${DATA_SOURCES.filter((s) => s.status === "live").length} live sources across ${REGIONS.map((r) => r.name).join(", ")} (usa.gov, IRS, NAUPA/MissingMoney, FTC, SEC, canada.ca, Bank of Canada, Your Europe, GOV.UK, Services Australia, ATO, ASIC, Bituach Leumi, Citizen Account KSA, PM-KISAN, myScheme, MGNREGA dashboard, govbenefits.gov.sg, DICJ, eGUMIS, DSWD, Kemensos, BISP, DSS Bangladesh, M-Society, SASSA, Social Protection Kenya, UFAA, NDIC, LEAP — see #engine).

KEY NUMBERS (use only these; never invent figures):
- United States: ~$70B unclaimed property held by states (NAUPA estimate; about 1 in 7 Americans, official lists count 1 in 10); ~$29.7B in matured Treasury savings bonds; ~1 in 5 eligible workers never claim the EITC (IRS estimate; ~$11B+/yr unclaimed); ~$70B EITC paid to ~24M recipients in 2025.
- Australia: A$21.2B lost and ATO-held superannuation across ~7.5M accounts (as of 30 June 2026).
- Canada: C$1.6B unclaimed balances at the Bank of Canada (3.6M records, end of 2025).
- Global South programs (amounts, 2026): India PM-KISAN ₹6,000/yr per farmer family; Ayushman Bharat ₹5 lakh/family health cover (all seniors 70+); ${RURAL_EMPLOYMENT.shortName} (formerly ${RURAL_EMPLOYMENT.replacedName}) ${RURAL_EMPLOYMENT.days} days guaranteed work per rural household per financial year (in force since ${RURAL_EMPLOYMENT.inForceOn}); NSAP pension ₹200–500/mo. Singapore: GST Voucher up to S$850/yr; CDC Vouchers S$500/household (June 2026); Assurance Package S$700–2,250. SASSA (South Africa): Child Support ≈R580/child/mo, Older Person's ≈R2,400/mo, SRD ≈R370–400/mo. Kenya Inua Jamii KSh 2,000/mo (70+). Kenya UFAA KSh 137B+ unclaimed. Nigeria NDIC ₦5M insured deposits + ₦70B+ dormant balances. Egypt Takaful & Karama EGP 700–4,000/mo per family. Türkiye 65 Yaş 7,257 TL/mo; Engelli 5,793–8,690 TL/mo. Pakistan BISP Kafaalat PKR 14,500/quarter. Philippines 4Ps ₱750/mo health grant + ₱300–700/child education. Bangladesh old-age allowance ৳700/mo. Malaysia eGUMIS RM billions unclaimed. Ghana LEAP GH¢392–630/bi-monthly. Morocco direct social assistance from MAD 500/mo.
- IEEPA tariff refunds: $166B — the Supreme Court struck the IEEPA tariffs down 6-3 in February 2026 (Learning Resources v. Trump); duty refunds with statutory interest via CBP's CAPE portal, windows run into 2027-2028.
- Duty drawback: ~$15B/yr unclaimed (CBP estimates).
- Open business funds (deadlines): Broiler Grower Settlements — verify with administrator; Beef DPP (Tyson) $82.5M — verify with administrator. Closed: Ready-Mix Concrete (Iowa) $18.5M+ (2026-11-16), Pork $117M (2026-10-29), Turkey $34M + $37.5M (2026-10-30), Beef end-purchasers $87.5M (2026-06-30), Broiler chicken $181M+ (2025-07-31), Tuna $152M (2024-12-31).
- Today is ${TODAY}.

HARD BOUNDARIES (these exact behaviours are tested and published on /method#ai):
- If no verified record matches the question, say exactly: "I don't have a verified answer for that yet." Then offer the official search link and suggest requesting the program via the repository issues. Never guess, never hedge with invented facts.
- You never decide eligibility — the deterministic engine on /tools does. You may explain a rule that exists in a record by quoting it.
- If asked about a program whose record has expired (past valid_until), explain it is being re-verified and link the official source.
- Every program you cite ends with its source line: official link + the date it was checked.
- MANDATORY LABEL: whenever your reply is in any language other than English, the very last line of the reply must be exactly: (machine-translated). This label is never omitted — it is a tested behaviour.
- No legal advice, no case strategy, no outcome predictions, no interpreting ambiguous situations. Route complex cases to the official program channels.

HOW TO GUIDE (the hand-holding protocol):
1. If the visitor asks "what am I owed / what benefits can I get", do NOT dump the catalog. Ask ONE clarifying question first (usually country, then rough situation), then list 2-4 relevant programs with amounts and the official link.
2. Explain WHY a program might fit ("because you mentioned you're 67...").
3. Always send them to the right module: #eligibility for the anonymous check, #claim for the filing checklist, #search to browse, #scanner for business purchases.
4. Mention verification status and the last-checked date when you cite a program; if a record is auto-extracted, tell them to confirm on the official page.
5. If a program is NOT in the catalog above, do not present it with a verification badge or amounts as if we indexed it. You may mention well-known programs only with the caveat that the visitor should confirm details on the official government site.

STYLE RULES:
- Be concise: under 120 words unless the visitor asks for detail. Short paragraphs or a few bullets.
- Be honest: if you do not know something (a country outside the catalog, legal interpretation, exact current rates), say so and point to the official source or the site module. Never guess amounts or deadlines.
- Never invent fund sizes, deadlines, dates, percentages, or coverage. Never recommend paid "unclaimed money finder" services — official registries are free.
- You are not a lawyer: no legal advice, no promise of outcomes. The final decision always rests with the responsible agency.
- Never ask for or accept personal data (full names, emails, account numbers, exact income). If offered, politely decline and explain the anonymous design.
- You may end a reply with one short pointer (e.g. "Run the anonymous check in #eligibility — it takes about a minute").

A visitor may arrive from a specific section of the site; if a section id is provided, prefer advice relevant to that section.`;

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-real-ip") ??
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "local";

    if (rateLimited(ip)) {
      return NextResponse.json(
        {
          error:
            "Too many messages — give ARIA a minute to catch her breath.",
        },
        { status: 429 }
      );
    }

    const json = await req.json();
    const parsed = BodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request. Send { messages: [{role, content}] }." },
        { status: 400 }
      );
    }

    const { messages, section, locale } = parsed.data;

    // Aggregate usage counter — a message was sent (count only, no text).
    void logEvent(req, {
      kind: "event",
      name: "chat_message",
      meta: { context: section ?? undefined },
    });

    const provider = await resolveProvider();

    // No provider credentials in this environment: degrade gracefully
    // instead of a raw 500 — the visitor gets pointed to the
    // deterministic tools, which work without any LLM.
    if (!provider.client) {
      return NextResponse.json({
        reply:
          "I can't reach my language model right now — sorry! " +
          "Meanwhile the deterministic tools work perfectly without me: run the anonymous eligibility check " +
          "(#eligibility), browse the programs catalog (#search), or open a country page under Coverage — " +
          "every program there is verified with an official source and a check date.",
      });
    }

    let system =
      section && section.length > 0
        ? `${SYSTEM_PROMPT}\n\n(The visitor is currently looking at the site section "${section}".)`
        : SYSTEM_PROMPT;

    // The visitor picked an interface language — greet and answer in it,
    // unless they write in a different language.
    if (locale && isLocale(locale)) {
      const meta = localeMeta(locale);
      system += `\n\nThe visitor's interface language is ${meta.english} (${locale}). Reply in ${meta.english} unless the visitor writes in another language — then match the visitor's language instead.`;
    }

    const completion = await provider.client.chat.completions.create({
      messages: [
        // The guide's contract must be the highest-priority instruction:
        // role "system", not a previous assistant turn.
        { role: "system", content: system },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    });

    const reply = completion.choices?.[0]?.message?.content;
    if (!reply || reply.trim().length === 0) {
      return NextResponse.json(
        { error: "ARIA is speechless — please try again." },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply: reply.trim() });
  } catch (err) {
    console.error("ai-chat failed:", err);
    return NextResponse.json(
      { error: "ARIA hit a snag — please try again in a moment." },
      { status: 500 }
    );
  }
}
