# Build and 5-Over Game Test Report

Date: 2026-12-15

Status: PASS

Correction pass completed: 2026-12-15

## Completed game verification

The seeded API was used to run and finish a public five-over match.

- Match code: `FCS-LCR-2026-A3E88A`
- First innings: `30/0` in `5.0` overs
- Second innings: `36/0` in `1.0` over, target `31`
- Final status: `COMPLETED`
- Immutable ball events: `36`
- Audit entries: `40`
- Player stats: finalized; generated match stats are not stale
- Public live score: completed status, scorecard, commentary, and overlay endpoints returned data

## Build checks

| Check | Result | Evidence |
|---|---|---|
| `corepack pnpm lint` | PASS | All workspace lint tasks completed successfully |
| `corepack pnpm build` | PASS | API TypeScript build and Next.js production build completed |
| Cricket core tests | PASS | 17 files, 63 tests passed |
| Auction core tests | PASS | 2 files, 12 tests passed |
| Full `corepack pnpm test` | PASS | API: 15 files, 31 tests; cricket-core: 17 files, 63 tests; auction-core: 2 files, 12 tests |
| API health | PASS | `/api/v1/health`, `/api/v1/health/db`, and `/api/v1/health/redis` returned 200 |
| PostgreSQL/Redis | PASS | Local runtime health checks passed |
| Web runtime | PASS | `/dashboard`, `/login`, and `/live/FCS-LCR-2026-A3E88A` returned 200 after clean restart |

## Corrections applied

### 1. Fix the failing scoring unit-test mock

Updated `apps/api/src/modules/scoring/scoring.service.spec.ts` to mock and
assert `client.match.update`, and added the missing `version` and
`scorerEpoch` values to the match context fixture.

The full test suite now passes.

### 2. Repair the running web dev server state

The stale generated Next.js output was moved out of the source tree, the web
build was recreated, and the dev server was restarted. The previous missing
vendor-chunk failure no longer reproduces:

```txt
apps/web/.next/server/vendor-chunks/lucide-react@0.468.0_react@19.2.7.js
```

All checked web routes now return HTTP 200.

### 3. Keep bodyless endpoint test helpers bodyless

The first automated game runner sent a JSON `null` body to `start-chase` and
`complete`. The API endpoints are bodyless; the runner must omit `-Body`
entirely for those calls. This was a test-runner issue, not a product defect.

## Runtime evidence

- API, PostgreSQL, and Redis were running locally.
- The match flow used authenticated admin/scorer roles.
- `START_MATCH`, `START_CHASE`, `SCORE_BALL` (36), `COMPLETE_MATCH`, and
  `FINALIZE_PLAYER_STATS` audit actions were recorded.
- The public endpoints remained read-only during verification.

## Remaining non-blocking note

The Next.js build reports that the Next.js ESLint plugin is not detected in the
ESLint configuration. This does not currently block compilation, lint, or
runtime checks, but the configuration should be modernized separately.
