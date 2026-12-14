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

## Phase 2 — data & rule engine integrity (pending)
