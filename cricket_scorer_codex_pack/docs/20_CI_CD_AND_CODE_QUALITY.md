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
