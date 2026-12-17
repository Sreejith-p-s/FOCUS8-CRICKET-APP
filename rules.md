# Engineering rules for Cric Engine

Use these rules when designing, implementing, and reviewing changes. [AGENTS.md](AGENTS.md)
defines the project constraints. The checks below describe what a change must prove,
including checks that the current scripts do not automate.

## 1. Keep rules in one place

| Area                    | Responsibility                                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `packages/cricket-core` | Own every scoring rule, strike change, extra, dismissal, innings transition, scorecard, result, and player statistic.              |
| `packages/auction-core` | Own purse limits, increments, pots, RTM, mother-team limits, and Rule 13.                                                          |
| `packages/shared`       | Share contracts, schemas, and constants without duplicating engine decisions.                                                      |
| `apps/api`              | Validate and authorize requests. Keep controllers and gateways thin. Services coordinate engines, transactions, and notifications. |
| `apps/web`              | Collect input and display server-approved state. Show pending, rejected, stale, and disconnected states explicitly.                |
| `prisma` and `infra`    | Manage persistence, migrations, and deployment. Keep domain calculations out of database adapters.                                 |

Keep engines pure and deterministic. Pass rules, time, and IDs as inputs when needed.
Engines must work without a database, network, framework, authentication, or UI.
Use named package exports, avoid deep imports across workspaces, and prevent circular dependencies.

Before introducing a service, queue, or cache, document the problem, data owner,
failure mode, recovery path, and how to measure the improvement. Prefer an existing
module when it meets the requirement.

## 2. Make score writes safe to retry and replay

1. Validate the command and verify the actor's role and access to this match.
2. In one database transaction, serialize writes for the match. Check for an
   already processed command before rejecting a stale version. Return the saved
   outcome for an identical retry. Reject reuse of a key with different input.
3. Check the expected match version for a new command. Reject conflicts and
   let the scorer refresh before deciding whether to resubmit.
4. Persist each delivery as an immutable `BallEvent`. Use the engine to derive
   `MatchState` and save the snapshot, version, audit record, command outcome,
   and pending notification together. Roll back the entire write on failure.
5. Publish only after commit. Retry failed delivery through the outbox. Consumers
   must ignore duplicate versions and fetch a fresh snapshot on gaps or reconnect.

Preserve the original delivery on undo or edit. Record the correction and its
target, actor, time, and reason. Audit every score update, undo, edit, innings
change, and completion. Replay using the match's rules and ordered event history,
including corrections. Preserve delivery order separately from correction arrival
order. Rebuilding a completed match must never double-count career statistics.

Serve public reads from the snapshot. Keep PostgreSQL authoritative across API
instances. A Redis outage must allow committed scores to be recovered by HTTP.

## 3. Test behavior at the right layer

Write a unit test before or alongside every rule change. For a bug, reproduce it
with a failing regression test first. Name the scenario and expected outcome.
Use small, independent fixtures and fixed inputs. Mock external boundaries only.
Calculate expected values independently of the function under test.

| Change                     | Evidence required                                                                                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cricket rule               | Vitest cases for normal, boundary, and invalid inputs. Assert relevant totals, legal balls, strike, wickets, and result. Compare incremental state with replay.   |
| Auction rule               | Test the exact limit, just below it, and just above it. Assert a rejected bid leaves purse and roster unchanged.                                                  |
| API write                  | Exercise the HTTP route with valid and invalid input, missing login, wrong role, and wrong match. Verify persisted effects and audit records.                     |
| Persistence or concurrency | Use isolated PostgreSQL data. Race two writes at the same version, retry a command, and force a rollback. Verify event count, snapshot, audit, and notifications. |
| Web or live updates        | Test loading, errors, keyboard access, duplicate submissions, and reconnects. Use separate scorer and anonymous viewer sessions for browser flows.                |

For example, score a four followed by a one-run wide under standard rules.
Assert five runs and one legal ball. Undo the wide and assert four runs and
one legal ball after replay. Check that the original event remains auditable.

Keep unit tests free of real timers, network calls, and shared mutable state.
For asynchronous integration tests, wait for observable results with a timeout.
Never use a developer's persistent database for destructive test setup.
Treat skipped, flaky, or undiscovered required tests as gaps. Report them explicitly.

## 4. Enforce TypeScript and lint quality

- Write application and test code in TypeScript. Preserve `strict`,
  `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes` in
  [tsconfig.base.json](tsconfig.base.json). Narrow `unknown` at trust boundaries.
- Follow [eslint.config.js](eslint.config.js). Explicit `any` is an error.
  Fix the cause of a lint or type error. If an exception is unavoidable, scope
  it to one line and explain why it is safe. Never disable a rule project-wide
  to pass a check.
- Follow [.prettierrc.json](.prettierrc.json). Run
  `corepack pnpm exec prettier --check <changed-file>` on each supported file.
  Keep unrelated formatting out of the change.
- Run both lint and type checking. Review warnings and introduce no new ones.
  Check changed scripts outside the workspaces separately.

## 5. Design for secure operation

- Deny access by default. Mark public endpoints explicitly. Anonymous viewers
  may read and subscribe only. Require an authorized scorer or admin for every
  score mutation, including corrections. Enforce permissions on the server.
- Use explicit DTOs and runtime validation for writes. Apply rate limits to
  authentication, public live reads, and mutations. Use a strict CORS allowlist,
  secure headers, hashed refresh tokens, and refresh token rotation.
- Keep secrets out of source control, logs, and client bundles. Document
  configuration with placeholders in `.env.example`. Return stable error codes
  without stack traces or database details.
- Keep schema and event changes compatible with existing records. Test migrations
  on disposable data, verify replay, and document recovery before deployment.
  Bound list queries and check indexes against actual query patterns.
- Log request ID, match ID, action, version, latency, and error code where applicable.
  Monitor write failures, database latency, pending notifications, and reconnects.
  Measure against the [performance targets](docs/18_NON_FUNCTIONAL_REQUIREMENTS.md)
  under a documented load before claiming an improvement.

## 6. Verify before merging

Run from the repository root. For a clean PostgreSQL environment, install with
`corepack pnpm install --frozen-lockfile` and run `corepack pnpm prisma:generate`.
Build shared and cricket packages before checking the API because it imports their
generated declarations.

```sh
corepack pnpm --filter @cricket-scorer/shared build
corepack pnpm --filter @cricket-scorer/cricket-core build
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

Use `corepack pnpm test:core` or `corepack pnpm test:auction` for focused runs.
For schema changes, also run `corepack pnpm prisma:validate` and exercise
`corepack pnpm prisma migrate dev` against a disposable development database.
Follow the [local storage guide](docs/26_TEMPORARY_STORAGE.md) for SQLite.
Verify production locking and concurrency on PostgreSQL.

**Check what actually ran.** Workspace Vitest scripts allow zero tests.
`corepack pnpm test:e2e` currently runs the API Vitest suite. Check the test
names and counts before claiming HTTP, database, or browser coverage. For a
changed user journey, run the [end-to-end scenario](docs/14_TESTING_STRATEGY.md)
in Playwright or record the manual steps and results if automation is missing.

In the change summary, list the behavior changed, tests run, any missing
verification, and recovery steps for data changes. Update affected architecture,
API, schema, and rule documentation. For release readiness, follow the
[senior QA checklist](docs/23_SENIOR_QA_DEV_AGENT.md).
