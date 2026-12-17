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
