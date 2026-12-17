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
│   ├── auction-core/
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
| `packages/auction-core` | Pure 2026 cricket auction rules engine |
| `packages/shared` | Shared types, constants, validation schemas |
| `prisma` | Database schema, migration, seed |
| `infra` | Docker, nginx, deployment, backups |
| `docs` | Build specification |

## Important Rule
The API can import cricket-core. The frontend may import shared display types. Do not let cricket-core import API, DB, or UI code.
