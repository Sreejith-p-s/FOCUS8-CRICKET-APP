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
