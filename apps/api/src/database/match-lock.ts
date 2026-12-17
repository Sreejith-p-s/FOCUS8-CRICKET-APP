import type { Prisma } from "@prisma/client";

export async function lockMatch(
  client: Prisma.TransactionClient,
  matchId: string,
): Promise<void> {
  if (process.env.STORAGE_MODE === "sqlite") {
    // Acquire SQLite's write lock before reading the authoritative snapshot.
    await client.$executeRaw`UPDATE "Match" SET "id" = "id" WHERE "id" = ${matchId}`;
    return;
  }
  await client.$queryRaw`SELECT id FROM "Match" WHERE id = ${matchId} FOR UPDATE`;
}
