import { ConfigService } from "@nestjs/config";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { HealthService } from "./health.service";

describe("HealthService", () => {
  it("reports database health when a probe query succeeds", async () => {
    const service = new HealthService(
      {
        $queryRaw: vi.fn(() => Promise.resolve([{ "?column?": 1 }])),
      } as unknown as PrismaService,
      new ConfigService(),
    );

    await expect(service.db()).resolves.toEqual(
      expect.objectContaining({ status: "ok" }),
    );
  });

  it("reports redis as unhealthy when REDIS_URL is missing", async () => {
    const service = new HealthService(
      {} as PrismaService,
      new ConfigService({ REDIS_URL: "" }),
    );

    await expect(service.redis()).resolves.toEqual(
      expect.objectContaining({
        status: "error",
        detail: "REDIS_URL is not set",
      }),
    );
  });
});
