import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { MatchAccessGuard } from "./match-access.guard";
import type { AuthenticatedUser } from "../types/authenticated-request";

function contextFor(
  user: AuthenticatedUser,
  matchId = "match_1",
): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        user,
        params: { matchId },
      }),
    }),
  } as unknown as ExecutionContext;
}

function prismaWithMatch(match: {
  createdById: string;
  scorerId: string | null;
}): PrismaService {
  return {
    match: {
      findUnique: vi.fn(() => Promise.resolve(match)),
    },
  } as unknown as PrismaService;
}

describe("MatchAccessGuard", () => {
  it("allows super admins without querying match ownership", async () => {
    const prisma = prismaWithMatch({ createdById: "other", scorerId: null });
    const guard = new MatchAccessGuard(prisma);

    await expect(
      guard.canActivate(
        contextFor({
          id: "admin",
          email: "admin@example.com",
          role: UserRole.SUPER_ADMIN,
        }),
      ),
    ).resolves.toBe(true);
  });

  it("allows organizers who created the match", async () => {
    const guard = new MatchAccessGuard(
      prismaWithMatch({ createdById: "organizer", scorerId: null }),
    );

    await expect(
      guard.canActivate(
        contextFor({
          id: "organizer",
          email: "organizer@example.com",
          role: UserRole.ORGANIZER,
        }),
      ),
    ).resolves.toBe(true);
  });

  it("allows assigned scorers", async () => {
    const guard = new MatchAccessGuard(
      prismaWithMatch({ createdById: "organizer", scorerId: "scorer" }),
    );

    await expect(
      guard.canActivate(
        contextFor({
          id: "scorer",
          email: "scorer@example.com",
          role: UserRole.SCORER,
        }),
      ),
    ).resolves.toBe(true);
  });

  it("rejects users without match access", async () => {
    const guard = new MatchAccessGuard(
      prismaWithMatch({ createdById: "organizer", scorerId: "scorer" }),
    );

    await expect(
      guard.canActivate(
        contextFor({
          id: "other",
          email: "other@example.com",
          role: UserRole.SCORER,
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
