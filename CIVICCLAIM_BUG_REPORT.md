# CIVICCLAIM BUG REPORT — full audit findings & fixes

Legend: 🔴 P1 (security/privacy/runtime), 🟡 P2 (integrity/ correctness), 🔵 P3 (hygiene/UX).
Status: FOUND (not yet fixed) · FIXED (fix verified by gates) · WONTFIX (justified).

## Phase 0 — found & fixed

| # | Sev | Location | Defect | Status |
| --- | --- | --- | --- | --- |
| A1 | 🔵 | `scripts/*.js` (10 files) | lint: `no-require-imports` ×22 on plain CommonJS dev scripts | FIXED — scoped eslint override for `scripts/**/*.js` |
| A2 | 🔵 | `src/lib/i18n/dictionaries/sections/*` (20 files) | lint: anonymous `export default` ×20 | FIXED — codemod `scripts/lint-fix-anonymous-defaults.mjs` (named const + export) |
| A3 | 🔵 | various | 5 unused eslint-disable directives | FIXED — removed |
| A4 | 🔵 | `tsconfig.json` | tsc error from platform `skills/` dir polluting the app gate | FIXED — `skills` excluded (not app code, gitignored) |
| A5 | 🟡 | `src/components/recovery/eligibility-wizard.tsx:148` | REAL BUG: synchronous `setState` batch inside `useEffect` (URL prefill `?program=`/`?demo=personal`) — `react-hooks/set-state-in-effect` violation, cascading-render risk | FIXED — batch deferred via `requestAnimationFrame` + cleanup; deep-links preserved |
| A6 | 🟡 | `src/components/recovery/tariff-calculator.tsx:34` | Same pattern for `?demo=importer` deep-link prefill | FIXED — same rAF pattern |

## Phase 0 — found, scheduled

| # | Sev | Location | Defect | Phase |
| --- | --- | --- | --- | --- |
| B1 | 🔴 | `src/app/api/ai-chat/route.ts` (`TODAY`) | "Today is December 11, 2026" hardcoded → prompt tells ARIA wrong current date; settlement copy "deadline 2026-11-16 (days away)" already stale | 1 |
| B2 | 🔴 | `src/app/api/ai-chat/route.ts` | System prompt injected with `role: "assistant"` instead of `"system"` — provider-dependent behavior/quality degradation | 1 |
| B3 | 🔴 | `src/app/api/waitlist/route.ts` | On DB failure logs `{ email, company, source, dbErr }` to console → PII (emails) persisted in serverless logs, contradicts privacy posture | 1 |
| B4 | 🔴 | `src/lib/db.ts:43` | `new PrismaClient({ log: ["query"] })` unconditionally — production logs every SQL statement incl. bound params (emails of waitlist leads) | 1 |
| B5 | 🟡 | `src/lib/data-sources.ts` (`PROGRAM_COUNTS`) + copy in `layout.tsx`, `business/page.tsx`, i18n dicts, ai-chat prompt | Hardcoded counts (74/28/49/"66+") can drift from real data | 2 |
| B6 | 🟡 | `tests/` | No test suite at all (no Vitest, no `npm test` script) | 2 |
| B7 | 🟡 | `src/lib/eligibility-engine.ts:26` | `RESIDENCY_ORDER` dead code (declared, never used) | 2 |
| B8 | 🔵 | repo root | No `LICENSE` (MIT), no data license file (CC BY 4.0) — required for open-source grant submission | 3 |
| B9 | 🔵 | `package.json` | name `nextjs_tailwind_shadcn_ts` (template leftover), no `test` script | 2/3 |
| B10 | 🔵 | `src/app/api/route.ts` | Dead "Hello, world!" endpoint at `/api` | 3 |
| B11 | 🔵 | `.gitignore` | `db/*.db` covered but SQLite journal/WAL side files (`db/*.db-journal`, `-wal`, `-shm`) not | 1 |

## Phase 1 — security / serverless / privacy audit (COMPLETE)

| # | Sev | Location | Defect | Status |
| --- | --- | --- | --- | --- |
| B1 | 🔴 | `src/app/api/ai-chat/route.ts` | `TODAY = "December 11, 2026"` hardcoded → stale date in system prompt; "Ready-Mix $18.5M deadline 2026-11-16 (days away)" already wrong | FIXED — date computed at module load; Ready-Mix moved to the Closed list |
| B2 | 🔴 | `src/app/api/ai-chat/route.ts` | System prompt sent as `role: "assistant"` — provider-dependent degradation of instruction priority | FIXED — `role: "system"` |
| B3 | 🔴 | `src/app/api/waitlist/route.ts` | DB-failure path logged `{ email, company, source }` → PII in serverless logs | FIXED — logs only `{ source, dbErr }` |
| B4 | 🔴 | `src/lib/db.ts` | `new PrismaClient({ log: ["query"] })` in production → SQL + bound params (emails) written to logs | FIXED — query logging only when `NODE_ENV === "development"` |
| B11 | 🔵 | `.gitignore` | SQLite side files (`db/*.db-journal`, `-wal`, `-shm`) not ignored | FIXED — patterns added |
| C1 | 🟡 | `src/app/page.tsx:36`, `src/app/layout.tsx:144` | `dangerouslySetInnerHTML` with raw `JSON.stringify` — a `</script>` substring inside any dictionary value could break out of the tag (defense-in-depth; current strings are static and safe) | FIXED — `<` escaped as `\u003c` in both JSON-LD blocks |
| C2 | 🟡 | `src/components/recovery/scanner.tsx:116` | Same setState-in-effect cascade pattern (lint misses it across function boundary) in `?demo=importer` deep-link | FIXED — deferred via `requestAnimationFrame` + cleanup |
| C3 | 🟡 | `src/lib/scan-engine.ts` | UTF-8 BOM from Excel/Numbers exports glued to the first header cell, risking header sniffing failure | FIXED — `\uFEFF` stripped in `parsePurchases` |

### Phase 1 audit — verified clean (no fix needed)

- **Serverless Prisma/SQLite**: all DB access goes through the lazy `getDb()` singleton; on Vercel the URL resolves to `/tmp/recoveryos-db/custom.db` (writable, ephemeral by design); every route degrades gracefully on DB failure (`waitlist` → `ok:true, persisted:false`; `scan`/`events` → swallowed; `stats` → 500 with honest message). No build-time DB access (`next build` never calls `getDb()` — client is lazy). EROFS impossible outside `/tmp`.
- **Privacy (browser-local)**: wizard profile lives in React state only, never persisted, never fetched; scanner parses CSV fully in-browser — only `{rowsParsed, matchesFound}` integers are posted (`/api/scan` schema rejects anything else); library search sends country codes only; AI chat sends the visible conversation tail (≤12 turns) + section + locale; analytics is cookieless, IP truncated to 2 octets, meta whitelisted; no `NEXT_PUBLIC_*` vars; no PII in URL query strings.
- **XSS/links**: no `javascript:` URLs; all 19 `target="_blank"` anchors carry `rel="noopener noreferrer"`; mailto in report-error built from a fixed address + `encodeURIComponent`.
- **Files**: scanner input capped at 5 MB with a friendly toast; no `createObjectURL` usage (no revoke leaks possible); BOM handled (C3).
- **Secrets**: strict pattern scan over all tracked files → **0 real hits** (one self-referential match is the regex inside `scripts/full_audit.sh`, not a secret); `.env*` gitignored, `.env.example` carries empty values only; `.git-creds`/`.vercel-token` ignored.
- **Admin**: `/admin` + `/api/stats` fail-closed without `ADMIN_TOKEN` (≥8 chars); token kept in memory only, never stored.

### Phase 1 gates

`tsc --noEmit` **0 errors** · `npm run lint` **0 problems** · `npm run build` **OK (99/99 pages)** · secret scan **0 hits**

## Phase 2 — data & rule engine integrity (COMPLETE — 79/79 tests)

New Vitest suite (`npm test`): 7 files, 79 tests — data integrity (Zod), rule-engine boundaries, scan engine, analytics helpers, copy-count consistency.

| # | Sev | Location | Defect | Status |
| --- | --- | --- | --- | --- |
| B5 | 🟡 | `layout.tsx` (×6), `business/page.tsx` (×4), ai-chat prompt | Hardcoded counts (28/74/49) in copy could drift from data | FIXED — new server-only `src/lib/counts.ts` computes PROGRAM_TOTAL / COUNTRY_TOTAL / MARKET_TOTAL live from the data layer; client bundle untouched (slim snapshot stays, now test-enforced) |
| B7 | 🔵 | `eligibility-engine.ts` | `RESIDENCY_ORDER` dead code | FIXED — removed |
| B9 | 🔵 | `package.json` | template name `nextjs_tailwind_shadcn_ts`, no test script | FIXED — name `civicclaim` v1.0.0, `npm test` / `npm test:watch` added |
| B6 | 🟡 | `tests/` | No test suite existed | FIXED — created (see below) |
| C4 | 🔴 | `programs-data.ts` — `il-old-age-pension`, `il-income-support` (BTL Israel) | `sourceUrl`/`applyUrl` used `http://` (2 records not https) | FIXED — https |
| C5 | 🔴 | `world-registry.ts` — US "Class action funds" source | `url: "#settlements"` — an internal anchor instead of an official registry (violated "every entry points to an official service") | FIXED — now https://www.ftc.gov/refunds (official redress funds registry), title/note updated |
| C6 | 🔴 | `recovery-data.ts` — `claimStatus()` | Boundary bug: a deadline that passed <24h ago computed `Math.ceil(negative) → -0` and still showed **closing-soon** instead of closed | FIXED — timestamp comparison before day rounding; regression-tested at the exact boundary |
| C7 | 🟡 | `scan-engine.ts` — `parsePurchases` | Rows beyond MAX_ROWS=5000 stopped the loop silently: `rowsParsed` undercounted the file (6000-row file reported 5000) | FIXED — overflow lines now counted in `skipped` |
| C8 | 🟡 | Copy: guide.ts, README.md, llms.txt (×2), llms-full.txt (×2) | **"66+ official sources" — real count is 65** (stale claim shipped to users and AI engines); pricing CTA "Search 20 countries" (stale); llms-full "61 benefits" misleading (real: 34 benefits; 61 = "everything else") | FIXED — 65 sources everywhere, CTA → "Search 49 markets", precise pension/housing/others wording |

### The Vitest suite (`tests/`)

- `programs-data.test.ts` — strict Zod schema over all 74 programs: https source/apply URLs, `status: "verified"` only, real non-future check dates, non-empty steps/documents, ageMin≤ageMax, unique ids, country∈REGIONS, no placeholder text; **"no source — no result"** pinned by rejecting unverified/empty/http/JS/future-date records.
- `counts.test.ts` — `PROGRAM_COUNTS` snapshot must equal live recomputation (zero drift); every "N countries / N markets / N programs / N official sources" phrase in README, llms.txt, llms-full.txt and all 20 dictionary files must match the data layer exactly; llms-full pension/housing sentence verified against category math.
- `world-registry.test.ts` — all 49 markets: schema, unique codes, **flag emoji must match ISO code** (🇦🇸 regression), sanctions policy (no IR/KP/SY/RU/BY/CU), live markets must list ≥1 official source, aggregate sums, `matchSourcesForCountries` semantics.
- `recovery-data.test.ts` — settlement defs (windows ordered, rates sane, https admin URLs), `claimStatus` boundary matrix at a fixed clock, `fmtUSD` golden values, IEEPA contract pinned ($166B / 4.7% / Learning Resources).
- `eligibility-engine.test.ts` — inclusive age boundaries, income band semantics (skipped → unknown, never auto-fail), near-miss rule (exactly 1 unmet AND ≤2 unknowns), OR-situations, unknown/empty country → no results, match-before-near-miss ordering, every surfaced program verified.
- `scan-engine.test.ts` — sample CSV parses 14/14; BOM stripped; quoted commas; US/ISO dates; parenthesized negatives; TSV detection; 5000-row cap with overflow counted; IEEPA channel isolation (pre-2025 excluded, customs→drawback never double-counted); **golden $120,000 → $123,044** at a fixed clock; missed-vs-open totals; status sort order.
- `analytics.test.ts` — referrer classification, Accept-Language country, UA device class, IP truncation (IPv4 2 octets / IPv6 2 groups), aggregate-safe meta scrubbing with caps.

### Phase 2 gates

`tsc --noEmit` **0** · `npm run lint` **0 problems** · `npm test` **79/79** · `npm run build` **OK (99/99 pages)** · secret scan **0 hits**

## Phase 3 — frontend / routing / copy / licenses (COMPLETE)

| # | Sev | Location | Defect | Status |
| --- | --- | --- | --- | --- |
| C9 | 🟡 | `src/components/recovery/` (13 files) | Dead code from the pre-redesign UI: header, footer, hero, how-it-works, faq, pricing, channels, coverage, sponsorship, data-engine, business-cta, business-hero, tools-hub — 0 importers; the live design uses the `civic/*` layer | FIXED — deleted (in git history) |
| C10 | 🟡 | `recovery/header.tsx:42` | Logo link `href="#"` with aria-label "home" — dead button (inside the dead header) | FIXED — removed with C9 |
| C11 | 🔵 | i18n dictionaries (8 strings) + 4 file headers | Stale brand: "RecoveryOS" in live UI copy — button "Claim with RecoveryOS" (×3), footer lead, business page lead, waitlist label, FAQ answer, tools section title | FIXED — all → "CivicClaim"; remaining "RecoveryOS" mentions are explicitly labeled heritage (ai-chat prompt, README title = repo name) |

### Phase 3 audit — verified clean (browser, production build, 375px viewport)

- **Links**: link-audit script (`scripts/link-audit.ts`) — 27 distinct internal hrefs, all resolve to real routes/public files; zero `href="#"`, zero 404s; `/business` form posts to the validated `/api/waitlist` (no Stripe anywhere).
- **Sitemap/robots**: `sitemap.ts` = 11 static routes + one URL per program (matches `generateStaticParams`), canonical `SITE_URL` (civicclaim.tech); `robots.txt` explicitly allows search + AI crawlers with sitemap pointer.
- **Hydration**: full browser session over `/`, `/tools`, `/business`, `/privacy`, `/coverage`, `/data` — **zero console messages, zero page errors** (no hydration mismatch warnings).
- **Mobile 375px**: no horizontal overflow on any checked page (`scrollWidth === clientWidth`).
- **Wizard flow (live browser run)**: Start → country select → Continue → Back → Continue → **Start over resets to the intro screen**; the `?demo=personal` deep-link lands on results (8 match cards), `?demo=importer#scanner` auto-runs the sample scan ("14 rows analyzed, $47,328–$51,347, 9 channels").
- **Licenses**: root `LICENSE` (MIT) existed and is committed; created `DATA_LICENSE` (CC BY 4.0 — covers the registry, world-registry, settlement data, Directory Index API/CSV); README now links both and documents `npm test`.

### Phase 3 gates

`tsc --noEmit` **0** · `npm run lint` **0 problems** · `npm test` **79/79** · `npm run build` **OK (99/99)**

## Phase 4 — final sweep, e2e & deploy (COMPLETE)

| # | Sev | Check | Result |
| --- | --- | --- | --- |
| — | 🟢 | `TODO`/`FIXME`/`XXX`/`HACK` in `src/` | **0 hits** |
| — | 🟢 | `console.log` in `src/` | **0 hits** (intentional graceful `console.error` degradations in API routes only) |
| — | 🟢 | Stripe (payment SDK) | **absent** (mentions are a CSS-design comment and CSV-export format names) |
| — | 🟢 | hardcoded secrets / `.env` / logs in git | **0** (strict pattern scan over tracked files; `.gitignore` covers `.env*`, `db/*.db*`, `.git-creds`, `.vercel-token`) |
| — | 🟢 | `href="#"`, dead buttons | **0** (link-audit: 27 hrefs, all resolve) |
| — | 🟢 | stale "RecoveryOS" in live copy | **0** (only explicitly-labeled heritage notes + README repo-name title) |

### E2E verification (local, fresh production build)

- `npx tsc --noEmit` → 0 errors · `npm run lint` → 0 problems · `npm test` → **79/79** · `npm run build` → 99/99 pages
- `npm run start` (standalone): all 21 routes **HTTP 200**; API smoke: waitlist validation 400 on bad email, scan counter `{"ok":true}`, events sink 204; **zero server errors** (no Prisma/SQLite failures, EROFS impossible — DB resolves to `/tmp` on serverless and degrades gracefully)

### Deploy & production verification

- Branch `fix/civicclaim-full-bugbash` merged into `main` (merge commit `c35aacc`, non-force) and pushed — Vercel auto-deployed **https://civicclaim.tech**.
- Live checks (2026-12-14): all 21 prod routes HTTP 200 · 0 × RecoveryOS in served HTML · llms.txt + llms-full carry "65 official sources" (was 66) · pension sentence matches the data (11/10/2/61) · Israel program pages serve https BTL links · `/api/waitlist` validates live · sitemap/robots OK.
- Non-coder summary delivered: `CIVICCLAIM_DEPLOY_STEPS_RU.md`.

## FINAL TALLY

- **20 defects found and fixed** (A1–A6, B1–B4, B7, B9, B11, C1–C11 — B5/B6/B8 covered by the counts/licensing work, B10 by the dead-code purge)
- **79 regression tests added** where zero existed before
- **All verification gates green** at every phase checkpoint
- **Live site verified on all routes after deploy**
