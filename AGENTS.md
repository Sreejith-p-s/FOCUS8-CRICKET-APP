# AGENTS.md

## Project Mission
Build a secure, scalable cricket scoring platform for local cricket matches using a real `cric engine` architecture. The app must let an umpire/scorer create a match, score ball-by-ball, share a live score link with teams/viewers, and automatically maintain player legacy/career stats without compromising the integrity of the scoring rules.

## Non-Negotiable Architecture Rules
1. The cricket scorer must be implemented as a separate core package: `packages/cricengine`.
2. All cricket rules, scoring calculations, striker rotation, extras, wickets, innings logic, scorecard generation, result calculation, and player-stat calculations must live inside `packages/cricengine`.
2b. All auction rules (purse, increments, pots, RTM, mother-team limits, Rule 13) must live inside `packages/auction-core`.
3. Do not place scoring logic inside frontend components, API controllers, WebSocket gateways, or database services.
4. UI, API, and persistence layers are consumers of the engine; they must not redefine or duplicate cricket rules.
5. Every ball must be persisted as an immutable `BallEvent`. Ball events are the source of truth.
6. `MatchState` is only a fast live snapshot derived from ball events. It must be rebuildable from `BallEvent` records.
7. Public users can view live scores without login. Only authenticated and authorized scorers/admins can update scores.
8. Every score update, undo, edit, innings change, and match completion must be audit logged.
9. Score updates must run in a database transaction: save event, recalculate state, update snapshot, write audit log, then emit live event.

## Preferred Stack
- Monorepo: pnpm workspaces
- Frontend: Next.js React PWA
- Backend: NestJS Node.js API
- Database: PostgreSQL
- ORM: Prisma
- Realtime: Socket.IO with Redis adapter
- Validation: Zod or class-validator DTOs
- Auth: JWT access token + refresh token rotation
- Tests: Vitest/Jest for core, Supertest for API, Playwright for e2e
- Deployment: Docker, Nginx, managed Postgres, managed Redis

## Repository Layout
```txt
apps/web/                 # Next.js PWA
apps/api/                 # NestJS API
packages/cricengine/    # Pure cricket scoring engine
packages/auction-core/    # Pure cricket auction engine
packages/shared/          # Shared types, constants, schemas
prisma/                   # Database schema, migrations, seed
infra/                    # Docker, nginx, deployment scripts
docs/                     # Detailed specifications
```

## Development Rules
- TypeScript only.
- Prefer pure functions in `packages/cricengine`.
- No database, network, auth, or UI dependencies inside `packages/cricengine`.
- Keep controllers thin. Business orchestration goes into services.
- Use explicit DTOs and validation for every write endpoint.
- Add tests for every scoring rule before or with implementation.
- Avoid `any` unless there is a clear reason and a comment.
- Use named exports in packages.
- Do not commit secrets. Use `.env.example` only.
- Any correction/edit to scoring must preserve historical audit trail.

## Security Rules
- Use RBAC for `SUPER_ADMIN`, `ORGANIZER`, `SCORER`, `TEAM_CAPTAIN`, `PLAYER`, `PUBLIC`.
- Public routes must be explicitly marked public.
- Score mutation endpoints must require scorer/admin access to the match.
- Add rate limits to auth, public live score, and score mutation endpoints.
- Store refresh tokens hashed.
- Validate all request bodies.
- Use secure headers and strict CORS allowlist.

## Required Commands
Use these commands where applicable after implementation:
```bash
pnpm install
pnpm lint
pnpm test
pnpm test:core
pnpm test:e2e
pnpm prisma migrate dev
pnpm dev
```

## Definition of Done
A task is done only when:
1. Code compiles.
2. Relevant tests pass.
3. Scoring logic has unit tests.
4. API write endpoints are validated and protected.
5. Public live score remains read-only.
6. No scoring rule is implemented outside `packages/cricengine`.
7. Documentation is updated if architecture, API, schema, or rules changed.

## Senior QA and Developer Agent
For release-readiness or "is it running" requests, use `docs/23_SENIOR_QA_DEV_AGENT.md`.
This agent must verify runtime services, login/RBAC, database persistence, frontend UX,
realtime updates, stats, and audit logs, and must clearly separate code defects from
missing access or unavailable local services.
