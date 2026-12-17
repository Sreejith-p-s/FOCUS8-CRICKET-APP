# Phase 1 implementation review — 11 December 2026

Baseline: Cricket_App_Phase_1_Architecture(1).md, version 1.0.

## Architecture decision

Retain the existing NestJS/Next.js monorepo and packages/cricket-core as required by AGENTS.md. The proposed cricket-engine directory and managed identity recommendation do not require replacing existing infrastructure.

## Implemented in this review

Core delivery validation now rejects fractional, nonfinite, negative and unsafe extras, extras without a category, dismissals of players outside the current batting pair, and caught/bowled/LBW dismissals on wides or no-balls (with further no-ball restrictions). Ten regression tests cover invalid inputs and a valid non-striker run-out.

## Observed gaps requiring implementation

- BallEvent has one extras category and cannot represent no-ball plus byes separately.
- RuleProfile and MatchState lack free-hit state, scorer epoch and authoritative match version.
- The scoring transaction locks the match and persists events/snapshot/audit, but the inspected scoreBall path has no command-ID retry handling or transactional outbox.
- Retired-hurt wicket totals are fixed in the reducer and scorecard. Retirement still needs a separate non-delivery event model.
- Rules need bowler quotas, explicit counted versus legal deliveries, immutable versioned snapshots and disabled undefined custom modes.
- Complete verification remains necessary for identity claims, private visibility, role handover, correction dependencies, offline reconciliation and finalization-driven career projections.

## Release status

12 December retry-safety update: score-ball now requires a UUID commandId. A unique per-match receipt stores actor, normalized input hash and committed response within the scoring transaction. Identical retries return the original receipt even after innings completion; changed input or actor is rejected. The scorer persists one pending command in localStorage before sending and offers manual retry after reload, blocking additional scoring/undo until resolved. Definite validation rejection clears it. This is single-command recovery, not the specified IndexedDB offline queue or epoch/version reconciliation. PostgreSQL migration 20261212030000_scoring_commands is supplied but untested against PostgreSQL. SQLite schema sync succeeded. 26 API tests, workspace typecheck/lint and API build pass. Existing clients must now supply commandId.

12 December match-flow update: added core createChaseState, authenticated start-chase endpoint, transactional chase creation and audit, real match share link, match lifecycle controls, and scoring-screen restoration with lineup dropdowns. Added two chase unit tests (51 core tests total). API tests remain 25 passing; lint, typecheck and API build passed. infra/local-match-smoke.ts creates a synthetic one-over match and verified login, lineup, toss, scorer assignment, six first-innings deliveries, chase target, winning run and completion against SQLite. The successful run used port 4001 because the watcher's attempt to stop the older API on 4000 failed with Windows Access denied. This is an API smoke test, not browser acceptance or completion of all Phase 1 requirements. The session-fencing, immutable-correction, offline and publication gaps above remain open.

12 December update: added persistent temporary SQLite setup/seed/dev commands and a development-only production guard. Canonical PostgreSQL schema is retained. SQLite transaction write locks replace PostgreSQL FOR UPDATE only in local mode. Setup and seed succeeded; a fresh process read 2 users, 2 teams and 8 players. API database health returned status ok, web server reached ready, workspace typecheck/lint passed, and 25 API tests passed. This removes the local database availability blocker; it does not implement the remaining feature gaps below. See 26_TEMPORARY_STORAGE.md for storage lifecycle and migration limitations.

Follow-up implementation: fixed wide-plus-running-run rotation, retired-hurt totals and fall of wickets, rejection of deliveries after completion, and fail-fast invalid-event replay. Undo now selects the latest innings first and locks/rebuilds/audits in one database transaction. Rebuild resets its initial state and exposes replay failures as HTTP conflicts. Corrections cannot cross innings. Added five core acceptance tests and an API undo-lock regression.

Verification: 49 cricket-core tests and 12 auction tests pass. Workspace lint and typecheck pass. Database verification is blocked by Prisma P1001 at localhost:5432; this is an environment blocker, not evidence that database flows work. The event schema, scorer fencing, idempotency/outbox, offline UI and finalization remain incomplete.

This is an initial review and validation patch, not complete Phase 1 implementation or release approval. Database integration, browser workflows, concurrency and device recovery have not been verified in this review. Git status could not be obtained: the supplied workspace is not recognized as a Git repository.
