import { afterEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { lockMatch } from "./match-lock";

afterEach(() => vi.unstubAllEnvs());
describe("match storage locks", () => {
  it("uses a write lock in temporary SQLite storage", async () => {
    vi.stubEnv("STORAGE_MODE", "sqlite");
    const client = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      $queryRaw: vi.fn(),
    };
    await lockMatch(client as unknown as Prisma.TransactionClient, "match-1");
    expect(client.$executeRaw).toHaveBeenCalledOnce();
    expect(client.$queryRaw).not.toHaveBeenCalled();
  });
  it("retains PostgreSQL row locking by default", async () => {
    vi.stubEnv("STORAGE_MODE", "postgres");
    const client = {
      $executeRaw: vi.fn(),
      $queryRaw: vi.fn().mockResolvedValue([]),
    };
    await lockMatch(client as unknown as Prisma.TransactionClient, "match-1");
    expect(client.$queryRaw).toHaveBeenCalledOnce();
    expect(client.$executeRaw).not.toHaveBeenCalled();
  });
});
