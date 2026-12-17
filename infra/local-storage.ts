import { readFile, writeFile, mkdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";

// Local-only SQLite setup. The canonical PostgreSQL schema stays unchanged.
const root = resolve(import.meta.dirname, "..");
const mode = process.argv[2] ?? "setup";
const databaseUrl = `file:${resolve(root, "prisma/local.db").replaceAll("\\", "/")}`;
function run(args: string[], local = true) {
  const result = spawnSync("corepack", ["pnpm", ...args], {
    cwd: root, stdio: "inherit", shell: process.platform === "win32",
    env: { ...process.env, ...(local ? { DATABASE_URL: databaseUrl, STORAGE_MODE: "sqlite" } : {}) },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (mode === "status") {
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    console.log(JSON.stringify({ users: await db.user.count(), teams: await db.team.count(), players: await db.player.count() }));
  } finally { await db.$disconnect(); }
} else if (mode === "postgres") {
  run(["exec", "prisma", "generate", "--schema", "prisma/schema.prisma"], false);
} else if (mode === "dev") {
  run(["dev"]);
} else if (mode === "seed") {
  run(["exec", "tsx", "prisma/seed.ts"]);
} else if (mode === "setup") {
  await mkdir(resolve(root, "prisma"), { recursive: true });
  const schema = (await readFile(resolve(root, "prisma/schema.prisma"), "utf8"))
    .replace('provider = "postgresql"', 'provider = "sqlite"')
    .replaceAll(' @default("{}")', "");
  await writeFile(resolve(root, "prisma/schema.local.prisma"), schema);
  run(["exec", "prisma", "generate", "--schema", "prisma/schema.local.prisma"]);
  run(["exec", "prisma", "db", "push", "--schema", "prisma/schema.local.prisma"]);
} else {
  throw new Error("Expected setup, seed, dev or postgres");
}
