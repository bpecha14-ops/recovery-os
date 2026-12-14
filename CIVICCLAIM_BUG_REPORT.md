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

## Phase 1 — security / serverless / privacy audit (in progress)

Findings appended below as the audit proceeds.

| # | Sev | Location | Defect | Status |
| --- | --- | --- | --- | --- |
| C1 | — | — | (pending) | — |
