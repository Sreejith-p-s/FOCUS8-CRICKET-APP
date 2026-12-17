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
