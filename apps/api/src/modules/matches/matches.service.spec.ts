import { BadRequestException } from "@nestjs/common";
import { MatchStatus, TossDecision, UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import type { StatsService } from "../stats/stats.service";
import { MatchesService } from "./matches.service";

function matchFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: "match_1",
    teamAId: "team_a",
    teamBId: "team_b",
    createdById: "organizer_1",
    scorerId: null,
    status: MatchStatus.READY,
    tossWinnerId: "team_a",
    tossDecision: TossDecision.BAT,
    overs: 10,
    players: [{ playerId: "p1" }, { playerId: "p2" }],
    ...overrides,
  };
}

function prismaWithMatch(match: Record<string, unknown>): PrismaService {
  return {
    match: {
      findUnique: vi.fn(() => Promise.resolve(match)),
    },
  } as unknown as PrismaService;
}

function statsServiceMock(): StatsService {
  return {
    finalizeMatchStats: vi.fn(),
  } as unknown as StatsService;
}

describe("MatchesService", () => {
  it("requires a scorer before starting a match", async () => {
    const service = new MatchesService(
      prismaWithMatch(matchFixture()),
      statsServiceMock(),
    );

    await expect(
      service.start("match_1", {
        id: "organizer_1",
        email: "organizer@example.com",
        role: UserRole.ORGANIZER,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("requires toss before starting a match", async () => {
    const service = new MatchesService(
      prismaWithMatch(
        matchFixture({
          scorerId: "scorer_1",
          tossWinnerId: null,
          tossDecision: null,
        }),
      ),
      statsServiceMock(),
    );

    await expect(
      service.start("match_1", {
        id: "organizer_1",
        email: "organizer@example.com",
        role: UserRole.ORGANIZER,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
