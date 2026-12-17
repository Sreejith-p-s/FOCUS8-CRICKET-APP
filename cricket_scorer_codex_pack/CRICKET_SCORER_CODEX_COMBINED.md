---

# FILE: AGENTS.md

# AGENTS.md

## Project Mission
Build a secure, scalable cricket scoring platform for local cricket matches where an umpire/scorer can create a match, score ball-by-ball, share a live score link with teams/viewers, and automatically maintain player legacy/career stats.

## Non-Negotiable Architecture Rules
1. The cricket scorer must be implemented as a separate core package: `packages/cricket-core`.
2. All cricket rules, scoring calculations, striker rotation, extras, wickets, innings logic, scorecard generation, result calculation, and player-stat calculations must live inside `packages/cricket-core`.
3. Do not place scoring logic inside frontend components, API controllers, WebSocket gateways, or database services.
4. Every ball must be persisted as an immutable `BallEvent`. Ball events are the source of truth.
5. `MatchState` is only a fast live snapshot derived from ball events. It must be rebuildable from `BallEvent` records.
6. Public users can view live scores without login. Only authenticated and authorized scorers/admins can update scores.
7. Every score update, undo, edit, innings change, and match completion must be audit logged.
8. Score updates must run in a database transaction: save event, recalculate state, update snapshot, write audit log, then emit live event.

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
packages/cricket-core/    # Pure cricket scoring engine
packages/shared/          # Shared types, constants, schemas
prisma/                   # Database schema, migrations, seed
infra/                    # Docker, nginx, deployment scripts
docs/                     # Detailed specifications
```

## Development Rules
- TypeScript only.
- Prefer pure functions in `packages/cricket-core`.
- No database, network, auth, or UI dependencies inside `packages/cricket-core`.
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
6. No scoring rule is implemented outside `packages/cricket-core`.
7. Documentation is updated if architecture, API, schema, or rules changed.


---

# FILE: CODEX_TASK_PROMPTS.md

# Codex Task Prompts

Use these prompts one by one. Do not run all at once.

## Prompt 1: Repo Setup
```txt
Read AGENTS.md, PLANS.md, docs/03_MONOREPO_STRUCTURE.md, and docs/20_CI_CD_AND_CODE_QUALITY.md. Create the monorepo structure with pnpm workspaces, TypeScript configs, linting, test setup, apps/web, apps/api, packages/cricket-core, packages/shared, prisma, and infra. Add Docker Compose for Postgres and Redis. Do not implement business logic yet.
```

## Prompt 2: Cricket Core Engine
```txt
Read docs/05_CRICKET_CORE_ENGINE_SPEC.md, docs/06_SCORING_RULES.md, and docs/21_DATA_MODEL_EVENTS.md. Implement packages/cricket-core as a pure TypeScript engine. Include types, rules, calculators, validators, scorecard generation, result calculation, player match stats calculation, and unit tests. No DB, UI, API, or network imports are allowed.
```

## Prompt 3: Database Schema
```txt
Read docs/07_DATABASE_SCHEMA_PRISMA.md and docs/21_DATA_MODEL_EVENTS.md. Create prisma/schema.prisma with all required models and indexes. Add seed data for two teams, players, an admin, and a scorer. Add migration scripts.
```

## Prompt 4: Backend Base
```txt
Read docs/10_BACKEND_MODULES.md, docs/12_SECURITY_RBAC_AUDIT.md, and docs/08_API_CONTRACT.md. Build the NestJS API structure with config, Prisma service, auth, users, teams, players, matches, innings, scoring, live-score, stats, and audit-log modules. Keep controllers thin.
```

## Prompt 5: Auth and Security
```txt
Implement JWT auth, refresh token rotation, RBAC guards, match access guard, public route decorator, rate limits, request validation, secure headers, and CORS allowlist based on docs/12_SECURITY_RBAC_AUDIT.md.
```

## Prompt 6: Match Creation Flow
```txt
Implement match creation, team selection, playing XI, toss, match code generation, and start innings APIs based on docs/02_END_TO_END_FLOW.md and docs/08_API_CONTRACT.md. Add tests.
```

## Prompt 7: Scoring API
```txt
Implement score-ball, undo-last-ball, edit/correction event, end innings, and complete match APIs. Use packages/cricket-core for all calculations. Use a DB transaction to save event, update match state, write audit log, and then emit realtime updates. Add API tests.
```

## Prompt 8: Realtime Live Score
```txt
Read docs/09_REALTIME_LIVE_SCORE.md. Implement Socket.IO live-score gateway with one room per match. Public users can subscribe by match code. Add public live-score endpoint and scorecard endpoint. Ensure no public mutation is possible.
```

## Prompt 9: Frontend PWA
```txt
Read docs/11_FRONTEND_PWA_ARCHITECTURE.md. Build the Next.js PWA screens: login, dashboard, create match wizard, scoring console, public live score page, scorecard, player profile, and leaderboard. Prioritize mobile-first scoring UX.
```

## Prompt 10: Player Legacy
```txt
Read docs/13_PLAYER_LEGACY_STATS.md. Implement player match stats, career stats, leaderboard, and basic badges after match completion. Career stats should be rebuildable from completed match events.
```

## Prompt 11: Testing and Hardening
```txt
Read docs/14_TESTING_STRATEGY.md, docs/18_NON_FUNCTIONAL_REQUIREMENTS.md, and docs/19_RISK_REGISTER.md. Add missing tests, security checks, health checks, observability, backups, and deployment files.
```


---

# FILE: PLANS.md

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


---

# FILE: README.md

# Cricket Scorer Codex Pack

This repository specification is for building a secure, scalable cricket scoring platform.

## Product Summary
The app lets an umpire/scorer:
- create a match,
- select teams and players,
- score every ball easily,
- share a public live score link,
- generate scorecards automatically,
- update player legacy/career stats after match completion.

## Core Design
The scorer is built as a pure core engine in `packages/cricket-core`. The app stores every ball as an event. Live score, scorecard, and player legacy are derived from those events.

## How to Use with Codex
1. Place all files from this pack into the repo root.
2. Ask Codex: `Read AGENTS.md, PLANS.md, and docs/00_MASTER_INDEX.md first.`
3. Ask Codex to build phase-by-phase, starting with repo setup and `packages/cricket-core`.
4. Do not ask Codex to build the whole app in one single task.

## Recommended First Codex Prompt
```txt
Read AGENTS.md, PLANS.md, and all files in docs. Build Phase 0 and Phase 1 only: monorepo setup and packages/cricket-core with tests. Do not build the UI yet. Ensure cricket-core has no database, network, UI, or auth dependencies.
```


---

# FILE: REQUIREMENTS_TRACEABILITY_MATRIX.md

# Requirements Traceability Matrix

| User Requirement | Implementation Area | Files/Modules | Acceptance Criteria |
|---|---|---|---|
| Umpire scoring platform | Scoring Console + Scoring API + Core Engine | `apps/web`, `apps/api/src/modules/scoring`, `packages/cricket-core` | Umpire can score a match ball-by-ball on mobile |
| Match creation | Match module | `apps/api/src/modules/matches`, `apps/web/src/app/matches/create` | Organizer can create match, teams, overs, venue, rules |
| Player score update | Ball events + scorecard + stats | `BallEvent`, `PlayerMatchStats`, `PlayerCareerStats` | Player score updates during match and final stats after completion |
| Player legacy tracking | Stats module | `apps/api/src/modules/stats`, `packages/cricket-core/stats` | Player profile shows career batting, bowling, fielding |
| Simple umpiring | Mobile-first scoring console | `ScoringConsole.tsx`, scoring DTOs | Common events are one or two taps |
| Share score across teams | Public live score page | `GET /live/:matchCode`, Socket.IO, `apps/web/src/app/live/[matchCode]` | Anyone with link can view live score without login |
| Secure app | Auth, RBAC, audit, validation | `auth`, `guards`, `audit-log`, DTOs | Public cannot mutate; scorer/admin permissions enforced |
| Scalable app | Event sourcing + snapshots + Redis realtime | `BallEvent`, `MatchState`, Redis adapter | Realtime can scale across API instances |
| Cricket scorer as core engine | Separate package | `packages/cricket-core` | No scoring logic outside core engine |
| Codex build support | AGENTS + PLANS + docs | `AGENTS.md`, `PLANS.md`, `docs/*` | Codex has clear repo instructions and phased plan |


---

# FILE: SENIOR_DEV_ACCEPTANCE_CHECKLIST.md

# Senior Developer Acceptance Checklist

Use this before accepting any Codex-generated implementation.

## Architecture
- [ ] `packages/cricket-core` exists and is the only place with scoring logic.
- [ ] API controllers are thin and call services.
- [ ] Database code does not contain cricket rule logic.
- [ ] Frontend components do not calculate authoritative score.
- [ ] Ball events are the source of truth.
- [ ] Match state is derived and rebuildable.

## Core Engine
- [ ] Pure TypeScript functions.
- [ ] No DB imports.
- [ ] No HTTP imports.
- [ ] No WebSocket imports.
- [ ] No frontend imports.
- [ ] Covers runs, extras, wickets, legal balls, striker rotation, overs, innings, result, scorecard, player stats.
- [ ] Has tests for wide, no ball, bye, leg bye, run out, caught, bowled, LBW, stumped, retired, undo, over end, result.

## Security
- [ ] Public live score is read-only.
- [ ] Score updates require authenticated scorer/admin.
- [ ] Match access guard checks scorer is assigned to match or organizer owns match.
- [ ] Refresh tokens are hashed.
- [ ] Sensitive env values are not committed.
- [ ] Rate limiting exists.
- [ ] Request bodies are validated.
- [ ] Audit logs capture score changes and admin actions.

## Database
- [ ] `BallEvent` is append-only or history preserving.
- [ ] `CorrectionEvent`/audit log exists for edits.
- [ ] Indexes exist for `matchId`, `matchCode`, `inningsId`, `sequenceNumber`, and player stat queries.
- [ ] Prisma migrations are checked in.
- [ ] Seed data works.

## Realtime
- [ ] Socket rooms are per match.
- [ ] Realtime emit happens only after transaction success.
- [ ] Viewers cannot emit score mutation events.
- [ ] Redis adapter is planned/implemented for horizontal scale.

## Frontend
- [ ] Scoring screen is mobile-first.
- [ ] Common scoring actions are one or two taps.
- [ ] Undo is obvious but protected.
- [ ] Public page works without login.
- [ ] Share button copies live score link.
- [ ] Player profile shows legacy stats.

## Testing
- [ ] Core unit tests pass.
- [ ] API integration tests pass.
- [ ] E2E test covers create match -> score -> live update -> complete match -> player stats.
- [ ] Load test exists for public live viewers.

## Production
- [ ] Docker files exist.
- [ ] Health endpoint exists.
- [ ] Database backup script exists.
- [ ] Logs include request ID/correlation ID.
- [ ] CI runs lint, test, and build.


---

# FILE: docs/00_MASTER_INDEX.md

# Master Index

Read these documents in this order:

1. `AGENTS.md` - durable Codex instructions.
2. `PLANS.md` - phase-by-phase build plan.
3. `docs/01_PRODUCT_REQUIREMENTS.md` - product scope.
4. `docs/02_END_TO_END_FLOW.md` - user and system flow.
5. `docs/03_SYSTEM_ARCHITECTURE.md` - architecture overview.
6. `docs/04_MONOREPO_STRUCTURE.md` - file/folder structure.
7. `docs/05_CRICKET_CORE_ENGINE_SPEC.md` - core scoring engine details.
8. `docs/06_SCORING_RULES.md` - cricket rules and local match rules.
9. `docs/07_DATABASE_SCHEMA_PRISMA.md` - database design.
10. `docs/08_API_CONTRACT.md` - API endpoints.
11. `docs/09_REALTIME_LIVE_SCORE.md` - live score delivery.
12. `docs/10_BACKEND_MODULES.md` - backend modules.
13. `docs/11_FRONTEND_PWA_ARCHITECTURE.md` - frontend design.
14. `docs/12_SECURITY_RBAC_AUDIT.md` - security, roles, audit.
15. `docs/13_PLAYER_LEGACY_STATS.md` - player legacy stats.
16. `docs/14_TESTING_STRATEGY.md` - tests.
17. `docs/15_OFFLINE_SYNC.md` - future offline support.
18. `docs/16_DEPLOYMENT_INFRA.md` - infrastructure.
19. `docs/17_OBSERVABILITY_BACKUP.md` - monitoring and backup.
20. `docs/18_NON_FUNCTIONAL_REQUIREMENTS.md` - scale, performance, reliability.
21. `docs/19_RISK_REGISTER.md` - risks and mitigations.
22. `docs/20_CI_CD_AND_CODE_QUALITY.md` - CI and quality.
23. `docs/21_DATA_MODEL_EVENTS.md` - event model.
24. `docs/22_PROMPTING_GUIDE_FOR_CODEX.md` - how to ask Codex to build safely.


---

# FILE: docs/01_PRODUCT_REQUIREMENTS.md

# Product Requirements

## Product Name
Working name: Cricket Scorer

## Goal
Create a simple local cricket scoring app where an umpire/scorer can create matches, score ball-by-ball, share live score with teams, and preserve player legacy stats.

## Primary Users
| User | Needs |
|---|---|
| Organizer | Create teams, players, matches, tournaments |
| Umpire/Scorer | Score match quickly and accurately |
| Team Captain | Manage team players and view team stats |
| Player | View match history and career stats |
| Public Viewer | Open shared link and view live score |

## MVP Scope
1. User login for admin/scorer/organizer.
2. Create team.
3. Add players.
4. Create match.
5. Select teams and playing XI.
6. Toss and innings setup.
7. Ball-by-ball scoring.
8. Undo last ball.
9. Public live score link.
10. Scorecard.
11. Complete match.
12. Player match stats and career stats.
13. Basic leaderboard.

## Out of Scope for MVP
- Payments.
- Native Android/iOS apps.
- Complex tournament scheduling.
- Video streaming.
- Fantasy cricket.
- Advanced analytics.

## Product Positioning
Simple scoring for local cricket. Serious stats for every player.

## Success Criteria
- A scorer can score a full 5-20 over match without paper.
- Viewers can follow a shared link without login.
- Player career stats update after match completion.
- Score can be recalculated from ball history.


---

# FILE: docs/02_END_TO_END_FLOW.md

# End-to-End Flow

## Match Setup Flow
```txt
Organizer logs in
  -> Creates/chooses Team A and Team B
  -> Adds/selects players
  -> Creates match with venue, overs, ball type, rules
  -> Selects playing XI
  -> Records toss winner and decision
  -> Assigns scorer/umpire
  -> Starts first innings
  -> App generates public live match link
```

## Scoring Flow
```txt
Scorer opens scoring console
  -> Selects striker, non-striker, bowler
  -> Taps scoring action for each delivery
  -> API validates permission and input
  -> API calls cricket-core
  -> BallEvent is saved
  -> MatchState is updated
  -> AuditLog is written
  -> Realtime update is emitted
  -> Public viewers see score update
```

## Public Viewer Flow
```txt
Viewer receives WhatsApp/live link
  -> Opens /live/:matchCode
  -> Sees score without login
  -> Subscribes to realtime match room
  -> Receives score updates
  -> Can view scorecard and result
```

## Match Completion Flow
```txt
Scorer ends innings or match
  -> cricket-core calculates result
  -> API finalizes match state
  -> PlayerMatchStats are generated
  -> PlayerCareerStats are updated
  -> AuditLog is written
  -> Result is shown publicly
```

## Correction Flow
Corrections must not silently delete history.

```txt
Scorer/admin chooses edit/undo
  -> System validates permission
  -> CorrectionEvent is created
  -> Affected score is recalculated from events
  -> MatchState is updated
  -> AuditLog stores old and new values
  -> Realtime correction update is emitted
```


---

# FILE: docs/03_SYSTEM_ARCHITECTURE.md

# System Architecture

## High-Level Architecture
```txt
Next.js PWA
  - Scorer UI
  - Public live score page
  - Player profile
        |
        v
NestJS API
  - Auth/RBAC
  - Match management
  - Scoring orchestration
  - Live score API
        |
        v
packages/cricket-core
  - Pure scoring engine
  - Rules and calculations
        |
        v
PostgreSQL + Redis
  - Ball events
  - Match state snapshots
  - Player stats
  - Socket scaling
```

## Design Pattern
Use an event-driven scoring model:
- `BallEvent` is the immutable source of truth.
- `MatchState` is a derived live snapshot.
- `Scorecard` is generated from events.
- `PlayerCareerStats` are derived from completed matches.

## Why This Architecture
- Easy to recalculate disputed scores.
- Easy to audit corrections.
- Works for realtime live score.
- Can support different local rules.
- Can scale public viewers independently.
- Core engine can be reused by web, mobile, backend, and future apps.

## Core Principle
The authoritative score is never calculated in the frontend. The frontend only displays server-approved match state.


---

# FILE: docs/04_MONOREPO_STRUCTURE.md

# Monorepo Structure

```txt
cricket-scorer/
├── AGENTS.md
├── PLANS.md
├── README.md
├── CODEX_TASK_PROMPTS.md
├── SENIOR_DEV_ACCEPTANCE_CHECKLIST.md
├── REQUIREMENTS_TRACEABILITY_MATRIX.md
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── docker-compose.yml
├── .env.example
├── apps/
│   ├── web/
│   └── api/
├── packages/
│   ├── cricket-core/
│   └── shared/
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   └── migrations/
├── infra/
│   ├── docker/
│   ├── nginx/
│   └── scripts/
├── tests/
│   ├── e2e/
│   └── load/
└── docs/
```

## Package Responsibilities
| Path | Responsibility |
|---|---|
| `apps/web` | Next.js PWA and public live score pages |
| `apps/api` | Backend APIs, auth, orchestration, realtime |
| `packages/cricket-core` | Pure cricket domain engine |
| `packages/shared` | Shared types, constants, validation schemas |
| `prisma` | Database schema, migration, seed |
| `infra` | Docker, nginx, deployment, backups |
| `docs` | Build specification |

## Important Rule
The API can import cricket-core. The frontend may import shared display types. Do not let cricket-core import API, DB, or UI code.


---

# FILE: docs/05_CRICKET_CORE_ENGINE_SPEC.md

# Cricket Core Engine Specification

## Location
`packages/cricket-core`

## Purpose
The cricket core engine is the brain of the app. It receives match state, ball events, and rules, then returns the next valid state, scorecard, result, and player stats.

## Engine Must Be Pure
The engine must not:
- read/write database,
- call APIs,
- open sockets,
- access browser APIs,
- handle auth,
- mutate external state.

## Public API
```ts
applyBallEvent(input: ApplyBallEventInput): ApplyBallEventResult
recalculateFromEvents(input: RecalculateInput): RecalculateResult
generateScorecard(input: ScorecardInput): Scorecard
calculatePlayerMatchStats(input: PlayerMatchStatsInput): PlayerMatchStats[]
calculateResult(input: ResultInput): MatchResult
validateBallEvent(input: ValidateBallEventInput): ValidationResult
```

## Suggested Internal Structure
```txt
packages/cricket-core/src/
├── index.ts
├── engine.ts
├── types.ts
├── rules/
│   ├── standard.rules.ts
│   ├── tennis-ball.rules.ts
│   ├── box-cricket.rules.ts
│   └── custom.rules.ts
├── calculators/
│   ├── team-score.calculator.ts
│   ├── batter-score.calculator.ts
│   ├── bowler-figures.calculator.ts
│   ├── extras.calculator.ts
│   ├── over.calculator.ts
│   ├── strike-rotation.calculator.ts
│   ├── partnership.calculator.ts
│   ├── scorecard.calculator.ts
│   ├── player-stats.calculator.ts
│   └── result.calculator.ts
├── validators/
│   ├── ball-event.validator.ts
│   ├── wicket.validator.ts
│   └── innings.validator.ts
└── tests/
```

## Input Example
```ts
applyBallEvent({
  currentState,
  event: {
    type: "BALL",
    strikerId: "p1",
    nonStrikerId: "p2",
    bowlerId: "p9",
    runsBatter: 4,
    extrasType: null,
    extrasRuns: 0,
    wicket: null,
  },
  rules: standardRules,
});
```

## Output Example
```ts
{
  nextState: {
    score: 46,
    wickets: 2,
    legalBalls: 33,
    oversText: "5.3",
    strikerId: "p1",
    nonStrikerId: "p2",
    bowlerId: "p9"
  },
  displayEvent: "4",
  derivedStatsPatch: {...},
  validationErrors: []
}
```

## Required Tests
- 0, 1, 2, 3, 4, 6 runs.
- Odd run changes striker.
- End of over changes striker.
- Wide adds extra but no legal ball.
- No ball adds extra but no legal ball.
- Bye/leg bye handling.
- Bowled/caught/LBW/stumped/run out.
- Run out with striker or non-striker out.
- Undo/recalculate.
- Target and result.


---

# FILE: docs/06_SCORING_RULES.md

# Scoring Rules

## Legal Ball Rules
A delivery is legal unless it is wide or no-ball.

| Event | Counts as legal ball? |
|---|---|
| Normal run | Yes |
| Dot ball | Yes |
| Wicket on legal delivery | Yes |
| Bye | Yes |
| Leg bye | Yes |
| Wide | No |
| No ball | No |

## Runs
Team score = batter runs + extras.

## Extras
| Extra | Team Runs | Batter Runs | Bowler Runs | Legal Ball |
|---|---:|---:|---:|---|
| Wide | At least 1 | 0 | Yes | No |
| No ball | At least 1 | Batter runs if hit | Yes | No |
| Bye | Runs taken | 0 | No | Yes |
| Leg bye | Runs taken | 0 | No | Yes |

## Strike Rotation
- Odd runs usually rotate strike.
- End of over rotates strike.
- If both odd run and end over happen, rotation effect combines.
- Wicket and run-out rules may override next striker.

## Wickets
Supported MVP wicket types:
- Bowled
- Caught
- LBW
- Stumped
- Run out
- Hit wicket
- Retired out
- Retired hurt

## Bowler Wicket Credit
| Wicket Type | Bowler Gets Wicket? |
|---|---|
| Bowled | Yes |
| Caught | Yes |
| LBW | Yes |
| Stumped | Yes |
| Hit wicket | Yes |
| Run out | No |
| Retired out | No |
| Retired hurt | No |

## End of Innings
Innings ends when:
- overs completed,
- wickets completed,
- target reached in chase,
- scorer manually ends innings,
- team declares/forfeits if rule enabled.

## Result Calculation
- Batting first team wins by runs if chasing team score is lower after innings.
- Chasing team wins by wickets if target is reached.
- Scores equal after both innings = tie, unless super over enabled.

## Local Rules Extension
Create rule profiles for:
- Standard cricket
- Tennis ball cricket
- Box cricket
- Custom local rules

Rule profile should define:
```ts
{
  ballsPerOver: 6,
  maxOvers: 10,
  playersPerSide: 8,
  lastManBatting: false,
  allowRetiredOut: true,
  wideCountsAsLegalBall: false,
  noBallCountsAsLegalBall: false,
  superOverEnabled: false
}
```


---

# FILE: docs/07_DATABASE_SCHEMA_PRISMA.md

# Database Schema - Prisma

## Database
Use PostgreSQL.

## Core Models
```prisma
model User {
  id           String   @id @default(cuid())
  name         String
  email        String   @unique
  passwordHash String
  role         UserRole
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
}

enum UserRole {
  SUPER_ADMIN
  ORGANIZER
  SCORER
  TEAM_CAPTAIN
  PLAYER
}

model Team {
  id          String   @id @default(cuid())
  name        String
  shortName   String?
  logoUrl     String?
  createdById String
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model Player {
  id            String   @id @default(cuid())
  name          String
  phone         String?
  photoUrl      String?
  battingStyle  String?
  bowlingStyle  String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

model TeamPlayer {
  id        String   @id @default(cuid())
  teamId    String
  playerId  String
  role      String?
  createdAt DateTime @default(now())

  @@unique([teamId, playerId])
  @@index([playerId])
}

model Match {
  id             String      @id @default(cuid())
  matchCode      String      @unique
  teamAId        String
  teamBId        String
  venue          String?
  overs          Int
  matchType      String
  status         MatchStatus @default(DRAFT)
  tossWinnerId   String?
  tossDecision   TossDecision?
  rulesProfile   Json
  createdById    String
  scorerId       String?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@index([matchCode])
  @@index([status])
}

enum MatchStatus {
  DRAFT
  READY
  LIVE
  INNINGS_BREAK
  COMPLETED
  ABANDONED
}

enum TossDecision {
  BAT
  BOWL
}

model MatchPlayer {
  id       String @id @default(cuid())
  matchId  String
  teamId   String
  playerId String
  role     String?

  @@unique([matchId, playerId])
  @@index([matchId, teamId])
}

model Innings {
  id            String        @id @default(cuid())
  matchId       String
  inningsNumber Int
  battingTeamId String
  bowlingTeamId String
  status        InningsStatus @default(NOT_STARTED)
  target        Int?
  startedAt     DateTime?
  endedAt       DateTime?

  @@unique([matchId, inningsNumber])
  @@index([matchId, status])
}

enum InningsStatus {
  NOT_STARTED
  LIVE
  COMPLETED
}

model BallEvent {
  id              String   @id @default(cuid())
  matchId          String
  inningsId        String
  sequenceNumber   Int
  overNumber       Int
  ballInOver       Int
  legalBallNumber  Int?
  strikerId        String
  nonStrikerId     String
  bowlerId         String
  runsBatter       Int      @default(0)
  extrasType       ExtrasType?
  extrasRuns       Int      @default(0)
  isLegalBall      Boolean
  wicketType       WicketType?
  outPlayerId      String?
  fielderId        String?
  rawInput         Json
  createdById      String
  createdAt        DateTime @default(now())
  isVoided         Boolean  @default(false)
  voidedByEventId  String?

  @@unique([inningsId, sequenceNumber])
  @@index([matchId, inningsId])
  @@index([strikerId])
  @@index([bowlerId])
}

enum ExtrasType {
  WIDE
  NO_BALL
  BYE
  LEG_BYE
}

enum WicketType {
  BOWLED
  CAUGHT
  LBW
  STUMPED
  RUN_OUT
  HIT_WICKET
  RETIRED_OUT
  RETIRED_HURT
}

model MatchState {
  id             String   @id @default(cuid())
  matchId         String   @unique
  inningsId       String?
  battingTeamId   String?
  bowlingTeamId   String?
  score           Int      @default(0)
  wickets         Int      @default(0)
  legalBalls      Int      @default(0)
  oversText       String   @default("0.0")
  strikerId       String?
  nonStrikerId    String?
  bowlerId        String?
  target          Int?
  requiredRuns    Int?
  ballsRemaining  Int?
  status          MatchStatus
  snapshot        Json
  updatedAt       DateTime @updatedAt
}

model AuditLog {
  id          String   @id @default(cuid())
  actorUserId String?
  action      String
  entityType  String
  entityId    String
  matchId     String?
  before      Json?
  after       Json?
  ipAddress   String?
  userAgent   String?
  createdAt   DateTime @default(now())

  @@index([matchId])
  @@index([actorUserId])
  @@index([createdAt])
}
```

## Additional Models
Add as implementation progresses:
- `PlayerMatchStats`
- `PlayerCareerStats`
- `Tournament`
- `TournamentTeam`
- `RefreshToken`
- `CorrectionEvent` if separate from audit logs.

## Indexing Rules
- `Match.matchCode` unique and indexed.
- `BallEvent.matchId + inningsId` indexed.
- `BallEvent.inningsId + sequenceNumber` unique.
- `PlayerCareerStats.playerId` unique.
- `AuditLog.matchId` indexed.


---

# FILE: docs/08_API_CONTRACT.md

# API Contract

Base path: `/api/v1`

## Auth
```http
POST /auth/register
POST /auth/login
POST /auth/refresh
POST /auth/logout
GET  /auth/me
```

## Teams
```http
POST /teams
GET  /teams
GET  /teams/:teamId
PATCH /teams/:teamId
POST /teams/:teamId/players
DELETE /teams/:teamId/players/:playerId
```

## Players
```http
POST /players
GET  /players
GET  /players/:playerId
PATCH /players/:playerId
GET  /players/:playerId/stats
GET  /players/:playerId/matches
```

## Matches
```http
POST /matches
GET  /matches
GET  /matches/:matchId
PATCH /matches/:matchId
POST /matches/:matchId/playing-xi
POST /matches/:matchId/toss
POST /matches/:matchId/assign-scorer
POST /matches/:matchId/start
POST /matches/:matchId/complete
```

## Innings
```http
POST /matches/:matchId/innings/start
POST /matches/:matchId/innings/:inningsId/end
POST /matches/:matchId/innings/:inningsId/change-batter
POST /matches/:matchId/innings/:inningsId/change-bowler
```

## Scoring
```http
POST /matches/:matchId/score-ball
POST /matches/:matchId/undo-last-ball
POST /matches/:matchId/correct-ball
GET  /matches/:matchId/events
GET  /matches/:matchId/scorecard
```

### Score Ball Request
```json
{
  "inningsId": "inn_123",
  "strikerId": "p1",
  "nonStrikerId": "p2",
  "bowlerId": "p9",
  "runsBatter": 4,
  "extrasType": null,
  "extrasRuns": 0,
  "wicket": null
}
```

### Wicket Example
```json
{
  "inningsId": "inn_123",
  "strikerId": "p1",
  "nonStrikerId": "p2",
  "bowlerId": "p9",
  "runsBatter": 0,
  "extrasType": null,
  "extrasRuns": 0,
  "wicket": {
    "type": "CAUGHT",
    "outPlayerId": "p1",
    "fielderId": "p8"
  }
}
```

## Public Live Score
No login required.

```http
GET /live/:matchCode
GET /live/:matchCode/scorecard
GET /live/:matchCode/commentary
```

Public live APIs must never allow mutations.

## Stats
```http
GET /stats/leaderboard
GET /stats/players/:playerId
GET /stats/teams/:teamId
```

## Admin/Audit
```http
GET /audit-logs?matchId=:matchId
```

## API Error Shape
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid scoring input",
    "details": []
  }
}
```

## API Success Shape
```json
{
  "success": true,
  "data": {}
}
```


---

# FILE: docs/09_REALTIME_LIVE_SCORE.md

# Realtime Live Score Architecture

## Goal
Teams and viewers should see score updates immediately after scorer records a ball.

## Technology
Use Socket.IO with Redis adapter for horizontal scaling.

## Rooms
Each match has one public room:
```txt
match:{matchCode}
```

Example:
```txt
match:F8-PAN-2026-001
```

## Events Emitted by Server
```txt
match:score-updated
match:wicket
match:innings-ended
match:completed
match:correction-made
match:error
```

## Client Subscription Flow
```txt
Public page opens /live/:matchCode
  -> Fetch initial score snapshot by HTTP
  -> Connect to Socket.IO
  -> Join room match:{matchCode}
  -> Receive score updates
```

## Scoring Flow with Realtime
```txt
Score request
  -> DB transaction begins
  -> Save BallEvent
  -> Recalculate MatchState
  -> Save AuditLog
  -> Commit transaction
  -> Emit match:score-updated
```

## Important Rules
- Do not emit realtime update before DB transaction commits.
- Public sockets can subscribe only; they cannot score.
- Score mutation must go through authenticated HTTP API or authenticated scorer socket if implemented later.
- Use Redis adapter when running multiple API instances.

## Payload Example
```json
{
  "matchCode": "F8-PAN-2026-001",
  "score": 72,
  "wickets": 4,
  "oversText": "7.3",
  "battingTeam": "Focus 8",
  "target": 96,
  "requiredRuns": 24,
  "ballsRemaining": 15,
  "striker": { "id": "p1", "name": "Rahul", "runs": 18, "balls": 10 },
  "nonStriker": { "id": "p2", "name": "Ajay", "runs": 7, "balls": 6 },
  "bowler": { "id": "p9", "name": "Kiran", "overs": "1.3", "runs": 12, "wickets": 1 },
  "lastOver": ["1", "4", "W", "0", "2", "1"]
}
```


---

# FILE: docs/10_BACKEND_MODULES.md

# Backend Modules

Backend app: `apps/api`

## Suggested Structure
```txt
apps/api/src/
├── main.ts
├── app.module.ts
├── config/
├── common/
│   ├── decorators/
│   ├── guards/
│   ├── filters/
│   ├── interceptors/
│   ├── middleware/
│   └── utils/
├── database/
│   ├── prisma.service.ts
│   └── transaction.service.ts
├── modules/
│   ├── auth/
│   ├── users/
│   ├── teams/
│   ├── players/
│   ├── matches/
│   ├── innings/
│   ├── scoring/
│   ├── live-score/
│   ├── stats/
│   ├── audit-log/
│   └── notifications/
└── websocket/
```

## Scoring Module
Must orchestrate, not calculate cricket rules.

```txt
scoring.controller.ts        # HTTP endpoints
scoring.service.ts           # Orchestration
scoring-transaction.service.ts # DB transaction flow
ball-event.service.ts        # Save/fetch event records
match-state.service.ts       # Persist derived state
```

## Scoring Transaction
```txt
1. Validate permission.
2. Fetch match, innings, rules, current state, recent events.
3. Call packages/cricket-core.
4. Save BallEvent.
5. Save MatchState.
6. Save AuditLog.
7. Commit transaction.
8. Emit realtime update.
```

## Live Score Module
Read-only public APIs.

```txt
live-score.controller.ts
live-score.service.ts
presenters/live-score.presenter.ts
presenters/scorecard.presenter.ts
```

## Stats Module
```txt
stats.service.ts
player-stats.service.ts
team-stats.service.ts
leaderboard.service.ts
```

Stats are finalized after match completion.


---

# FILE: docs/11_FRONTEND_PWA_ARCHITECTURE.md

# Frontend PWA Architecture

Frontend app: `apps/web`

## Goals
- Mobile-first scoring console.
- Public live score page should work without login.
- PWA installable later.
- Low-tap scoring experience.

## Suggested Routes
```txt
/login
/dashboard
/teams
/teams/[teamId]
/players
/players/[playerId]
/matches/create
/matches/[matchId]
/matches/[matchId]/score
/live/[matchCode]
/leaderboard
```

## Scoring Components
```txt
components/scoring/
├── ScoringConsole.tsx
├── RunsPanel.tsx
├── ExtrasPanel.tsx
├── WicketPanel.tsx
├── CurrentBatters.tsx
├── CurrentBowler.tsx
├── LastOver.tsx
├── UndoButton.tsx
├── WicketDetailsModal.tsx
├── ChangeBowlerModal.tsx
├── ChangeBatterModal.tsx
└── EndInningsModal.tsx
```

## Public Score Components
```txt
components/scorecard/
├── LiveScoreHeader.tsx
├── BattingScorecard.tsx
├── BowlingScorecard.tsx
├── FallOfWickets.tsx
├── Partnerships.tsx
├── OverSummary.tsx
├── MatchResult.tsx
└── ShareScoreButton.tsx
```

## UX Rules
- Runs 0,1,2,3,4,6 must be visible immediately.
- Extras and wickets should open focused modals.
- Undo should be easy but confirm for high-impact changes.
- Show current striker, non-striker, bowler, score, and overs at all times.
- Do not force viewers to login.
- Share link must be copyable and WhatsApp-friendly.

## Frontend Must Not
- Calculate authoritative score.
- Allow public users to mutate match.
- Store secrets.
- Trust local score without server confirmation.


---

# FILE: docs/12_SECURITY_RBAC_AUDIT.md

# Security, RBAC, and Audit

## Roles
| Role | Access |
|---|---|
| SUPER_ADMIN | Full system access |
| ORGANIZER | Create/manage own teams, matches, tournaments |
| SCORER | Score assigned matches |
| TEAM_CAPTAIN | Manage assigned team players |
| PLAYER | View own profile/stats |
| PUBLIC | View live score only |

## Route Protection
- All mutation routes require auth.
- Score mutation requires `SCORER`, `ORGANIZER`, or `SUPER_ADMIN` plus match access.
- Public live routes are read-only and explicitly public.

## Required Guards
```txt
jwt-auth.guard.ts
roles.guard.ts
match-access.guard.ts
public-route.decorator.ts
```

## Token Rules
- Short-lived access token.
- Refresh token rotation.
- Store hashed refresh tokens only.
- Revoke refresh token on logout.

## Audit Events
Audit these actions:
- user login failure/success optional,
- create/update team,
- create/update player,
- create match,
- update toss,
- start innings,
- score ball,
- undo ball,
- correct ball,
- end innings,
- complete match,
- update player stats.

## Audit Fields
```json
{
  "actorUserId": "user_123",
  "action": "SCORE_BALL",
  "entityType": "BallEvent",
  "entityId": "ball_123",
  "matchId": "match_123",
  "before": {},
  "after": {},
  "ipAddress": "",
  "userAgent": ""
}
```

## Security Controls
- Rate limit auth endpoints.
- Rate limit public live score reads.
- Rate limit scoring mutations.
- Validate all request DTOs.
- Use secure headers.
- Use strict CORS.
- Sanitize user-provided names for display.
- Do not expose internal IDs unnecessarily in public URLs; use match code.


---

# FILE: docs/13_PLAYER_LEGACY_STATS.md

# Player Legacy Stats

## Goal
Every completed match should update player legacy/career stats.

## Player Match Stats
Generated after match completion from ball events.

### Batting
- Runs
- Balls
- 4s
- 6s
- Strike rate
- Out/not out
- Dismissal type
- Batting position

### Bowling
- Balls
- Overs
- Runs conceded
- Wickets
- Economy
- Maidens if tracked
- Wides/no-balls conceded

### Fielding
- Catches
- Run outs
- Stumpings

## Career Stats
Career stats should be rebuildable from completed matches.

### Batting Career
- Matches
- Innings
- Runs
- Balls
- Highest score
- Average
- Strike rate
- 50s
- 100s
- 4s
- 6s
- Not outs

### Bowling Career
- Matches
- Innings
- Balls
- Overs
- Runs conceded
- Wickets
- Best bowling
- Average
- Economy
- Strike rate

### Fielding Career
- Catches
- Run outs
- Stumpings

## Update Timing
Do not permanently update career stats after every ball. Finalize after match completion.

## Correction After Completion
If a completed match is corrected:
1. Mark affected stats stale.
2. Recalculate player match stats from events.
3. Rebuild affected career stats.
4. Audit the correction.

## Leaderboards
MVP leaderboards:
- Most runs
- Highest score
- Most wickets
- Best economy minimum balls
- Most sixes
- MVP points


---

# FILE: docs/14_TESTING_STRATEGY.md

# Testing Strategy

## Testing Pyramid
1. Core engine unit tests: highest priority.
2. API integration tests.
3. Frontend component tests.
4. E2E tests.
5. Load tests for public live score.

## Core Engine Tests
Required files:
```txt
packages/cricket-core/src/tests/runs.spec.ts
packages/cricket-core/src/tests/wides.spec.ts
packages/cricket-core/src/tests/no-ball.spec.ts
packages/cricket-core/src/tests/bye-legbye.spec.ts
packages/cricket-core/src/tests/wickets.spec.ts
packages/cricket-core/src/tests/run-out.spec.ts
packages/cricket-core/src/tests/strike-rotation.spec.ts
packages/cricket-core/src/tests/over.spec.ts
packages/cricket-core/src/tests/result.spec.ts
packages/cricket-core/src/tests/recalculate.spec.ts
```

## API Tests
```txt
apps/api/test/auth.e2e-spec.ts
apps/api/test/create-match.e2e-spec.ts
apps/api/test/score-ball.e2e-spec.ts
apps/api/test/undo-ball.e2e-spec.ts
apps/api/test/live-score.e2e-spec.ts
apps/api/test/complete-match.e2e-spec.ts
```

## E2E Happy Path
```txt
1. Admin logs in.
2. Creates two teams.
3. Adds players.
4. Creates match.
5. Selects playing XI.
6. Toss and starts innings.
7. Scores multiple balls with runs, extras, wicket.
8. Public live page updates.
9. Completes match.
10. Player stats update.
```

## Load Test
Simulate many viewers opening one live match link.

Key metrics:
- API response time.
- Socket connection stability.
- CPU/memory.
- Redis pub/sub behavior.


---

# FILE: docs/15_OFFLINE_SYNC.md

# Offline Sync - Future Capability

## MVP Decision
MVP can be online-first. However, the event-driven model should support offline scoring later.

## Offline Design
```txt
Scorer records events locally
  -> Events get temporary client IDs
  -> Network comes back
  -> Events sync in sequence
  -> Server validates and persists
  -> Match state recalculates
```

## Required Future Fields
- `clientEventId`
- `clientSequenceNumber`
- `deviceId`
- `createdOfflineAt`
- `syncedAt`

## Conflict Strategy
- Server sequence is authoritative.
- If event sequence conflicts, scorer must resolve.
- Do not silently overwrite score.

## Why Ball Events Help
Because each delivery is an event, the app can queue events offline and replay them later.


---

# FILE: docs/16_DEPLOYMENT_INFRA.md

# Deployment Infrastructure

## MVP Deployment
| Component | Recommended |
|---|---|
| Frontend | Vercel or Docker-hosted Next.js |
| API | Docker container on cloud VM/App Platform |
| DB | Managed PostgreSQL |
| Redis | Managed Redis |
| Reverse Proxy | Nginx |
| Storage | S3-compatible storage later |

## Docker Files
```txt
infra/docker/api.Dockerfile
infra/docker/web.Dockerfile
docker-compose.yml
```

## Nginx
Use Nginx for:
- HTTPS termination if self-hosting.
- Reverse proxy to API and web.
- WebSocket upgrade headers.

## Environment Variables
Create `.env.example` with placeholders only:
```txt
DATABASE_URL=
REDIS_URL=
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
WEB_ORIGIN=
API_BASE_URL=
NODE_ENV=
```

## Health Checks
```http
GET /health
GET /health/db
GET /health/redis
```

## Backup
- Daily DB backup.
- Retain 7 daily backups initially.
- Manual restore script.


---

# FILE: docs/17_OBSERVABILITY_BACKUP.md

# Observability and Backup

## Logging
Include:
- request ID,
- user ID if authenticated,
- match ID for scoring requests,
- action name,
- latency,
- error code.

## Metrics
Track:
- score-ball request count,
- score-ball error count,
- live socket connections,
- active match rooms,
- public live score views,
- DB query latency,
- Redis connection status.

## Error Handling
Use structured errors:
```json
{
  "code": "MATCH_NOT_LIVE",
  "message": "Cannot score because match is not live"
}
```

## Backup
Files:
```txt
infra/scripts/backup-db.sh
infra/scripts/restore-db.sh
infra/scripts/health-check.sh
```

## Recovery Principle
If `MatchState` is corrupted, rebuild it from `BallEvent` records.


---

# FILE: docs/18_NON_FUNCTIONAL_REQUIREMENTS.md

# Non-Functional Requirements

## Performance
- Score-ball API should respond under 300 ms in normal conditions.
- Public live score initial load under 1 second for normal match data.
- Realtime score update should reach viewers within 1-2 seconds.

## Scalability
- BallEvent storage supports many matches.
- Redis Socket.IO adapter supports multiple API instances.
- Public live score pages are read-heavy and should be cache-friendly where possible.
- MatchState avoids recalculating full score for every viewer request.

## Reliability
- Score mutations must be transactional.
- Realtime emits only after DB commit.
- MatchState must be rebuildable.
- Audit logs must preserve correction history.

## Security
- RBAC enforced.
- Public live routes are read-only.
- Refresh token rotation.
- Rate limits.
- Input validation.

## Maintainability
- Clear package boundaries.
- Core engine is pure and heavily tested.
- Detailed docs kept updated.
- Simple module structure.

## Usability
- Scorer can record common balls in one or two taps.
- Public viewer should not need login.
- Share link works easily on WhatsApp.


---

# FILE: docs/19_RISK_REGISTER.md

# Risk Register

| Risk | Impact | Mitigation |
|---|---|---|
| Scoring rules become messy | Wrong scores, hard maintenance | Keep all rules in `packages/cricket-core` and test heavily |
| Public users update score | Serious integrity issue | RBAC, public read-only routes, match access guard |
| Score dispute | Loss of trust | Immutable BallEvent history and audit logs |
| Realtime emits failed score | Viewers see wrong score | Emit only after transaction commit |
| Internet is weak at turf | Scorer frustration | Future offline queue design |
| Duplicate players | Bad career stats | Duplicate prevention and merge flow |
| Codex mixes logic into UI | Technical debt | AGENTS.md rule + acceptance checklist |
| MatchState corruption | Wrong live score | Rebuild from BallEvent records |
| High public viewer load | App slow | MatchState snapshots, Redis, scalable sockets, caching |
| Unauthorized correction | Trust issue | Audit logs, RBAC, permission checks |


---

# FILE: docs/20_CI_CD_AND_CODE_QUALITY.md

# CI/CD and Code Quality

## Required Scripts
```json
{
  "scripts": {
    "dev": "pnpm --parallel dev",
    "build": "pnpm --recursive build",
    "lint": "pnpm --recursive lint",
    "test": "pnpm --recursive test",
    "test:core": "pnpm --filter @cricket-scorer/cricket-core test",
    "test:e2e": "pnpm --filter api test:e2e",
    "prisma:migrate": "pnpm prisma migrate dev",
    "prisma:seed": "pnpm prisma db seed"
  }
}
```

## CI Pipeline
Run on PR:
1. Install dependencies.
2. Type check.
3. Lint.
4. Unit tests.
5. API integration tests.
6. Build.

## Code Quality Rules
- No untested scoring changes.
- No secrets in repo.
- No direct DB logic in controllers.
- No authoritative scoring in frontend.
- No circular package imports.
- Prefer explicit types.
- Prefer small functions in core engine.

## PR Checklist
- [ ] Does this change touch scoring rules?
- [ ] Are core tests added/updated?
- [ ] Does API validation cover the input?
- [ ] Are permissions checked?
- [ ] Is audit log written for mutation?
- [ ] Is documentation updated?


---

# FILE: docs/21_DATA_MODEL_EVENTS.md

# Data Model Events

## Why Events
Every delivery is a business event. Storing events allows the app to recalculate score, audit disputes, and support corrections safely.

## Event Types
### BallEvent
A scoring delivery.

### CorrectionEvent
A historical correction or voiding of a previous event.

### InningsEvent
Start/end innings.

### MatchEvent
Start/complete/abandon match.

## BallEvent Fields
```ts
type BallEvent = {
  id: string;
  matchId: string;
  inningsId: string;
  sequenceNumber: number;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsBatter: number;
  extrasType: "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE" | null;
  extrasRuns: number;
  isLegalBall: boolean;
  wicket: null | {
    type: "BOWLED" | "CAUGHT" | "LBW" | "STUMPED" | "RUN_OUT" | "HIT_WICKET" | "RETIRED_OUT" | "RETIRED_HURT";
    outPlayerId: string;
    fielderId?: string;
  };
  createdById: string;
  createdAt: string;
};
```

## Event Ordering
Use `sequenceNumber` per innings. Do not rely only on timestamp.

## Undo Strategy
Preferred MVP:
- Mark last event as voided.
- Add audit log.
- Recalculate match state from non-voided events.

Avoid permanently deleting ball events.

## Rebuild Strategy
```txt
Fetch all non-voided events ordered by sequenceNumber
  -> cricket-core.recalculateFromEvents
  -> update MatchState
  -> regenerate scorecard/stats
```


---

# FILE: docs/22_PROMPTING_GUIDE_FOR_CODEX.md

# Prompting Guide for Codex

## Do Not Say
```txt
Build the complete cricket app.
```
This is too broad and may lead to messy code.

## Say This Instead
```txt
Read AGENTS.md, PLANS.md, and the relevant docs. Implement only Phase 1: packages/cricket-core. Add tests and do not create UI or DB logic yet.
```

## Recommended Pattern
1. Tell Codex which docs to read.
2. Tell Codex which phase to build.
3. Tell Codex what not to build.
4. Ask for tests.
5. Ask Codex to run lint/tests/build.

## Good Prompt Template
```txt
Read AGENTS.md, PLANS.md, and docs/[specific-doc]. Implement [specific phase]. Respect all architecture boundaries. Add or update tests. Run relevant checks. Summarize files changed and any assumptions.
```

## Review Prompt
```txt
Review the current implementation against SENIOR_DEV_ACCEPTANCE_CHECKLIST.md and REQUIREMENTS_TRACEABILITY_MATRIX.md. Identify missing requirements, security gaps, scoring logic leakage, untested rules, and scalability risks. Do not make changes yet; provide a prioritized fix list.
```

## Fix Prompt
```txt
Use the review findings to fix only the high-priority gaps. Do not change architecture. Add tests for every fix. Run relevant checks.
```
