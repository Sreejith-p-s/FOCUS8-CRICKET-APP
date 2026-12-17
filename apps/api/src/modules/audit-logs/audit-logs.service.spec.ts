import { BadRequestException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { AuditLogsService } from "./audit-logs.service";

describe("AuditLogsService", () => {
  it("limits audit log queries to a safe page size", async () => {
    const findMany = vi.fn(() => Promise.resolve([]));
    const service = new AuditLogsService({
      auditLog: { findMany },
    } as unknown as PrismaService);

    await service.list({ matchId: "match_1", take: "25" });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { matchId: "match_1" },
        take: 25,
        orderBy: { createdAt: "desc" },
      }),
    );
  });

  it("rejects invalid page sizes", async () => {
    const service = new AuditLogsService({} as PrismaService);

    await expect(service.list({ take: "500" })).rejects.toThrow(
      BadRequestException,
    );
  });
});
