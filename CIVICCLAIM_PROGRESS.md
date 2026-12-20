# CivicClaim — Full-Stack Audit & Bug Bash (Phases 0→4)

Branch: `fix/civicclaim-full-bugbash` · Live site: https://civicclaim.tech · Repo: https://github.com/bpecha14-ops/recovery-os

## Status: IN PROGRESS

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Reconnaissance + baseline + docs | ✅ done |
| 1 | Security, serverless Prisma/SQLite, privacy | ✅ done (B1–B4, B11, C1–C3) |
| 2 | Rule engine & data integrity + Vitest suite | ✅ done (79/79 tests; C4–C8 fixed; dynamic counts) |
| 3 | Frontend, routing, copy, licenses, UX | ✅ done (C9–C11 fixed; browser-verified) |
| 4 | Final sweep, e2e, merge & deploy | ✅ done (merged `c35aacc` → main → Vercel; production verified 2026-12-14) |

## Status: COMPLETE — all four phases finished, tested, verified, deployed

Final production verification (https://civicclaim.tech, 2026-12-14):
all 21 routes HTTP 200 · 0 × CivicClaim in served HTML · llms.txt/llms-full
carry the corrected "65 official sources" + precise pension wording ·
Israel program pages serve https BTL links · waitlist validation live ·
`$120,000 → $123,044` IEEPA demo intact. Local gates at merge time:
`tsc` 0 errors · `lint` 0 problems · **79/79 tests** · build 99/99 ·
zero hydration warnings · no 375px overflow · wizard Start/Continue/
Back/Start-over and both 1-click demos verified in a real browser.
| 3 | Frontend, routing, copy, licenses, UX | ⬜ pending |
| 4 | Final sweep, e2e, merge, deploy | ⬜ pending |

## Verification gates (run after every phase)

- `npx tsc --noEmit` → **0 errors**
- `npm run lint` → **0 errors, 0 warnings**
- `npm test` (Vitest) → added in Phase 2
- `npm run build` → **OK (baseline established in Phase 0)**
- Secret-pattern scan → **0 hits**

## Phase 0 — Reconnaissance (completed)

### Repository map (actual, not assumed)

- `src/app/` — routes: `/`, `/about`, `/admin`, `/business`, `/contribute`, `/coverage`, `/data`, `/impact`, `/method`, `/privacy`, `/terms`, `/tools`, `/programs/[country]/[name]`, `error.tsx`, `not-found.tsx`, `sitemap.ts`, `layout.tsx`
- `src/app/api/` — `ai-chat`, `events`, `library-search`, `open-data/{csv,packages,schema}`, `scan`, `stats`, `waitlist`, root `api/route.ts`
- `src/lib/` — `db.ts` (lazy Prisma singleton), `eligibility-engine.ts`, `scan-engine.ts`, `programs-data.ts` (74 programs), `world-registry.ts` (49 markets), `recovery-data.ts`, `data-sources.ts` (41 sources), `analytics.ts`, `i18n/`
- `prisma/schema.prisma` — SQLite; models: WaitlistEntry, ScanRun, PageEvent
- `tests/` — **did not exist** (created in Phase 2); no `npm test` script existed
- No Stripe anywhere in the codebase (verified)
- `.gitignore` covers `.env*`, `db/*.db`, `.git-creds`, `.vercel-token` (journal files tightened in Phase 1)

### Baseline results (before fixes)

- `npx tsc --noEmit`: 1 error (platform `skills/` dir — excluded from tsconfig; app code 0)
- `npm run lint`: 22 errors + 25 warnings
- `npm run build`: OK (Next.js 16, standalone output)
- `scripts/count-check.ts`: 74 programs / 28 countries / 49 world markets / 41 data sources — no dupes, no bad URLs, no missing core fields

### Fixed in Phase 0

1. **22 lint errors** `@typescript-eslint/no-require-imports` in `scripts/*.js` (plain CommonJS dev utilities) — scoped eslint override added; not app code.
2. **20 lint warnings** `import/no-anonymous-default-export` in `src/lib/i18n/dictionaries/sections/*` — fixed via codemod `scripts/lint-fix-anonymous-defaults.mjs` (named const + default export).
3. **5 unused eslint-disable directives** — removed (auto-fix).
4. **tsc error in `skills/`** (platform sandbox dir, not the app) — `tsconfig.json` exclude updated.
5. **REAL BUG (React)**: `src/components/recovery/eligibility-wizard.tsx` and `src/components/recovery/tariff-calculator.tsx` called `setState` synchronously inside `useEffect` bodies (URL-driven prefill `?program=`, `?demo=`) — cascading-render risk flagged by `react-hooks/set-state-in-effect`. Fixed: the prefill batch is now deferred one frame via `requestAnimationFrame` with proper cleanup; behavior and deep-links preserved.

### Found in Phase 0 — scheduled for later phases (full detail in CIVICCLAIM_BUG_REPORT.md)

- **P1** `ai-chat`: `TODAY` hardcoded to "December 11, 2026" (stale — deadline copy "days away" already wrong). → Phase 1
- **P1** `ai-chat`: system prompt sent with `role: "assistant"` instead of `"system"`. → Phase 1
- **P1** `waitlist` route: logs visitor email + company to serverless logs on DB failure (PII in logs). → Phase 1
- **P1** `db.ts`: `new PrismaClient({ log: ["query"] })` in production (SQL + params incl. emails in logs). → Phase 1
- **P2** `PROGRAM_COUNTS` hardcoded snapshot + hardcoded "74/28/49" numbers in copy/metadata. → Phase 2
- **P2** No test suite (`tests/` absent, no `npm test`). → Phase 2
- **P3** No `LICENSE` (MIT) / data license (CC BY 4.0) at repo root; `package.json` name is template `nextjs_tailwind_shadcn_ts`. → Phase 3
- **P3** Dead `/api` "Hello, world!" endpoint. → Phase 3
- **P3** `RESIDENCY_ORDER` dead code in eligibility-engine. → Phase 2

## Changelog of commits

- (Phase 0) `chore(audit): phase 0 recon, lint/tsc gates to zero, cascade-render fixes` — this commit
