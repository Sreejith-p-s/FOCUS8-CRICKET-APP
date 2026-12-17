# PLANS.md

## Build Strategy
Build the platform in small, verifiable phases. Do not start frontend UI before the core scoring engine and database model exist.

## Phase 0: Repo Setup
### Tasks
- Create pnpm monorepo.
- Add `apps/web`, `apps/api`, `packages/cricket-core`, `packages/shared`, `prisma`, `infra`, and `docs`.
- Add TypeScript config, lint config, test config, and formatting.
- Add Docker Compose for Postgres and Redis.

### Exit Criteria
- `pnpm install` works.
- `pnpm lint` runs.
- Empty app shells compile.

## Phase 1: Cricket Core Engine
### Tasks
- Create pure domain types.
- Implement legal ball calculation.
- Implement runs, extras, wickets, strike rotation, over calculation, result calculation.
- Implement `applyBallEvent`, `recalculateFromEvents`, `generateScorecard`, and `calculatePlayerMatchStats`.
- Add unit tests for all scoring rules.

### Exit Criteria
- `pnpm test:core` passes.
- No database/UI imports exist in `packages/cricket-core`.

## Phase 2: Database Schema
### Tasks
- Create Prisma schema for users, teams, players, matches, innings, ball events, match state, player stats, audit logs, refresh tokens.
- Add migration and seed data.
- Add indexes for match code, match events, player stats, and live-score queries.

### Exit Criteria
- Migration runs.
- Seed creates test teams, players, and admin/scorer.

## Phase 3: Auth and RBAC
### Tasks
- Register/login/logout/refresh.
- JWT access token and refresh token rotation.
- Guards: JWT, roles, match access.
- Public route decorator.

### Exit Criteria
- Public routes work without auth.
- Score mutation routes reject unauthorized users.

## Phase 4: Team and Player Management
### Tasks
- Create/list/update teams.
- Create/list/update players.
- Add players to teams.
- Add duplicate prevention and optional player merge plan.

### Exit Criteria
- Organizer can create teams and players.
- Player profiles can be fetched.

## Phase 5: Match Creation Flow
### Tasks
- Create match.
- Select teams and match rules.
- Generate unique public match code.
- Add playing XI.
- Add toss winner and decision.
- Start innings.

### Exit Criteria
- A match can move from `DRAFT` to `LIVE`.
- Public live URL is generated.

## Phase 6: Scoring API
### Tasks
- Implement `POST /matches/:matchId/score-ball`.
- Implement undo last ball.
- Implement correction/edit event without deleting history.
- Use DB transaction.
- Update match state and audit logs.

### Exit Criteria
- Every score mutation produces a ball/correction event, match state, and audit log.
- Core scoring tests and API scoring tests pass.

## Phase 7: Realtime Live Score
### Tasks
- Add Socket.IO gateway.
- Create room per match.
- Emit score updates after transaction commits.
- Add read-only public live score endpoint.

### Exit Criteria
- Public viewer sees live score update without refresh.
- Public viewer cannot mutate score.

## Phase 8: Frontend PWA
### Tasks
- Login page.
- Dashboard.
- Match creation wizard.
- Umpire scoring console.
- Public live score page.
- Scorecard and share button.
- Player profile and leaderboard.

### Exit Criteria
- Umpire can score a full match on mobile browser.
- Viewer can open a shared link and track score.

## Phase 9: Player Legacy
### Tasks
- Generate player match stats at match completion.
- Update career stats.
- Add leaderboards.
- Add badges later as extension.

### Exit Criteria
- Completed match updates player profile stats.

## Phase 10: Production Hardening
### Tasks
- Rate limiting.
- Security headers.
- Audit logs view.
- Error handling.
- Health checks.
- Backups.
- Docker production files.
- CI pipeline.

### Exit Criteria
- Production build succeeds.
- Core load path can support many public live viewers.
