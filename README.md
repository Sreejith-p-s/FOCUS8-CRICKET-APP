# Cric Engine – Cricket Scorer Monorepo

This repository is a cricket scoring platform designed around a real scoring engine rather than a UI-first app. The main idea is simple: every ball is treated as an immutable event, and the live score, scorecard, result, and player stats are derived from that event stream.

## Why this is different from a typical cric app
A normal score-tracking app often keeps score state in the frontend or in a single database row. This project is built around the `cric engine` model:

- `BallEvent` is the source of truth.
- `MatchState` is a derived live snapshot.
- `Scorecard` and legacy/player stats are rebuilt from the event history.
- Scoring rules, overs logic, strike rotation, extras, wickets, and result calculation live in `packages/cricket-core`.

This gives the app a clear audit trail, easier correction logic, cleaner realtime updates, and a reusable domain engine that can power the web app, APIs, and future clients. The UI and API layers are consumers of the engine's results; they are not the source of truth for scoring rules.

## Product Summary
The app lets an umpire/scorer:
- create a match,
- select teams and players,
- score every ball in real time,
- share a public live score link,
- generate scorecards automatically,
- update player legacy/career stats after match completion.

## Core Architecture
The scorer is built as a pure core engine in `packages/cricket-core`.

```txt
apps/web                # Next.js PWA for scorers and public viewers
apps/api                # NestJS API for auth, RBAC, scoring, and live score endpoints
packages/cricket-core   # Pure cricket rules and scoring engine
packages/auction-core   # Official 2026 auction rules engine
packages/shared         # Shared constants, types, and DTOs
prisma                  # Prisma schema, migrations, and seed data
infra                   # Docker, Nginx, deployment scripts
docs                    # Product, architecture, deployment, and QA docs
```

## Engine-first rules
The project follows a strict architecture:

1. `packages/cricket-core` owns all cricket rules.
2. Ball-by-ball scoring logic is not allowed in the frontend or API controller layer.
3. Every score update is persisted as an immutable event and can be recalculated from history.
4. Public users can view live score without login; only authorized scorers/admins can mutate matches.
5. Match results, scorecards, and player-stat summaries are all derived from event data.

## Local Seed Logins
After PostgreSQL is running and `corepack pnpm prisma:seed` has completed:

| Role | Email | Password |
|---|---|---|
| SUPER_ADMIN | `admin@cricketscorer.local` | `Admin123!` |
| SCORER | `scorer@cricketscorer.local` | `Scorer123!` |

## How to use this repo with Codex
1. Read `AGENTS.md`, `PLANS.md`, and `docs/00_MASTER_INDEX.md` first.
2. Build in phases instead of trying to create the entire app in one task.
3. Start with repo setup and `packages/cricket-core`.
4. Add API, database, realtime, and UI only after the engine is stable.

## Recommended first Codex prompt
```txt
Read AGENTS.md, PLANS.md, and all files in docs. Build Phase 0 and Phase 1 only: monorepo setup and packages/cricket-core with tests. Do not build the UI yet. Ensure cricket-core has no database, network, UI, or auth dependencies.
```

## Common development commands
```bash
pnpm install
pnpm lint
pnpm test
pnpm test:core
pnpm test:e2e
pnpm prisma migrate dev
pnpm dev
```

## Delivery mindset
This is not a simple cricket score sheet. It is a full `cric engine`-style system designed for auditability, correctness, and extensibility.

