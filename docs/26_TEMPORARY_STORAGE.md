# Temporary local storage

SQLite is an explicit development mode. The canonical PostgreSQL schema remains prisma/schema.prisma; local setup generates an ignored SQLite schema and persistent prisma/local.db file. Do not delete this file to restart the app.

From the repository root:

```powershell
corepack pnpm exec tsx infra/local-storage.ts setup
corepack pnpm exec tsx infra/local-storage.ts seed
corepack pnpm exec tsx infra/local-storage.ts dev
```

Setup does not request destructive data-loss acceptance. Seed creates development accounts. The dev command provides DATABASE_URL and STORAGE_MODE to both app processes. Restart through the same command. Normal pnpm dev continues to use the configured PostgreSQL environment.

SQLite score and undo transactions acquire a database write lock before reading snapshots. Production startup rejects SQLite mode. This is intended for one local API instance, not multi-instance production.

To restore PostgreSQL client generation:

```powershell
corepack pnpm exec tsx infra/local-storage.ts postgres
```

Then use the normal PostgreSQL environment and migrations. This command does not transfer local records. A tested export/import migration is still required before moving real local match data. Back up local.db while the app is stopped.

Redis health may remain unavailable in local mode. Do not interpret that as a SQLite failure, or interpret SQLite tests as PostgreSQL concurrency verification.
