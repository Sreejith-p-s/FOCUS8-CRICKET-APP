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
