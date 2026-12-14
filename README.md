# CivicClaim (RecoveryOS) — Unclaimed Capital Recovery OS

Live at **https://civicclaim.tech** (that domain is the primary production
URL; older deployment URLs 308-redirect to it). Status: **Live Public
Beta (v1.0)**.

A B2B2C Financial Recovery & RegTech platform — the Credit Karma model:
free forever for individuals, commercial for importers, SMBs and
enterprises. The consumer lane is a global directory of official
unclaimed-money databases: bank deposits, pensions, tax refunds,
insurance payouts, court funds and investor balances. The commercial
lane is in-browser recovery tooling for the $166B+ U.S. IEEPA
tariff-refund program (post-SCOTUS, CBP CAPE), duty drawback and B2B
class-action settlements.

## What's inside

- **Two lanes, above the fold** — consumers ($0 forever: unclaimed
  property, pensions, tax credits, settlements — 100% private,
  in-browser) and importers/SMBs (Commercial RegTech: ACE/purchase-CSV
  audit for IEEPA refunds, drawback, B2B settlements).
- **World Library** — 49 markets, 65+ official sources, every entry
  verified against the regulator's own publications (central banks,
  treasury programs, deposit insurers, securities regulators).
  OFAC-sanctioned jurisdictions are excluded by policy.
- **1-click demos for busy judges** — "Try 1-Click Sample Importer CSV
  ($123K IEEPA + Settlements)" and "Try 1-Click Personal Audit" render
  the full matching/claim output in under a second, entirely in the
  browser (also reachable directly from the homepage lanes).
- **Free scanner** — upload a purchases export (CSV/TSV) and match it
  against open class-action settlements, IEEPA tariff refunds and
  duty-drawback candidates. Parsing and matching happen entirely in
  your browser; the file is never uploaded anywhere.
- **Settlements browser** — open claims with deadlines, fund sizes and
  direct links to the court-appointed administrators.
- **IEEPA calculator** — estimate tariff-refund exposure with statutory
  interest for importers ($120K → $123,044 verified demo).
- **Commercial tiers** — Individual & Legal Aid $0 forever; Importer &
  SMB Recovery Pro $199/mo (or 10% success-fee pilot); Enterprise &
  Fintech API $1,500+/mo custom SLA (white-label eligibility engine,
  verified rule webhooks, bulk IEEPA matching, claim packets). The
  lightweight Public Directory Index (names, countries, summaries,
  official links) stays open under CC BY 4.0.
- **AI duo** — Goldie, a golden coin who roams the site as the live
  guide: she watches which section you are reading and drops contextual
  tips. Clicking Goldie opens the chat with a pre-filled question. The
  chat itself lives behind a quiet AI-spark button in the bottom-right
  corner and answers questions about unclaimed money in any language.
  The backend is provider-neutral: any OpenAI-compatible US/EU
  zero-data-retention endpoint (`OPENAI_API_KEY`/`OPENAI_BASE_URL`/
  `OPENAI_MODEL`); the chat stores nothing.
- **Languages** — the interface ships in English (source of truth) with
  a machine-translated Russian beta (labeled as such in the footer;
  other locales fall back to English per-key). The AI guide answers in
  any language you type. The i18n layer is built so adding a locale is
  a dictionary file, not a rewrite.

## Quick start

```bash
bun install                 # or: npm install
cp .env.example .env        # or create .env with DATABASE_URL
npx prisma db push          # creates the SQLite database
bun run dev                 # http://localhost:3000 (or: npm run dev:next)
```

Environment: `DATABASE_URL` (SQLite by default, any Prisma-supported
database in production).

## Tests

```bash
npm test                    # Vitest — 79 tests
```

The suite enforces the project's core promises: every program record
passes a strict schema ("no source — no result": official https source,
verified status, real check date, concrete next steps), the World Library
is sanctions-clean with ISO-correct flags, the eligibility engine's
boundaries are deterministic, the scan engine's math (including the
$120,000 → $123,044 IEEPA demo) is pinned, and every count shown in
shipped copy equals the live data layer.

## Privacy — read this first

**How the site works, honestly:**

- **World Library search** — the name you type is used only in your browser
  to personalize the on-screen checklist. It is never transmitted to our
  servers and never stored. Only the list of country codes you select is
  sent (over HTTPS) to build the checklist, and it is not stored either.
- **Scanner** — your purchases export is parsed and matched entirely in
  your browser. The file is never uploaded anywhere. The only thing ever
  recorded is two anonymous counters: rows parsed and matches found —
  no file contents, no names, no amounts.
- **Waitlist / claim-pack requests** — when you explicitly submit an email
  to join the launch list or request a claim pack, that email (and the
  optional company name) is stored for the sole purpose of contacting you
  about the thing you asked for. You can request deletion at any time —
  records are removed promptly and without questions.

Personal information submitted through the explicit signup forms is never
sold, rented, shared, transferred or disclosed to any third party, and is
never used for advertising, marketing or profiling. There are no trackers,
no analytics pixels and no advertising SDKs.

## Data sources

Every registry entry references an official operator (central bank,
treasurer, deposit insurer, securities regulator or court administrator).
Figures are compiled from official disclosures and major press. Where a
market has no public register yet, it is marked "researching" and points to
the responsible regulator — we never link to paid search services or
intermediaries.

## Tech

Next.js (App Router) · TypeScript · Tailwind CSS · Prisma · SQLite.
The world registry is a single typed data module (`src/lib/world-registry.ts`)
that drives the library UI, the search API and all headline statistics.

## License

- **Code** — MIT (see [LICENSE](./LICENSE)).
- **Compiled registry & metadata** — CC BY 4.0 (see
  [DATA_LICENSE](./DATA_LICENSE)): attribution to CivicClaim, link to the
  source package. Quoted official texts remain under their sources' terms;
  program rules belong to the responsible agencies.
- **The civicclaim.tech name and brand** — not covered by either license.
