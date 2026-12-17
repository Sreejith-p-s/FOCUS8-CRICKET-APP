import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { StatsService } from "./stats.service";

describe("StatsService", () => {
  it("rebuilds career stats from completed match stats", async () => {
    const upsert = vi.fn((input: { update: Record<string, unknown> }) =>
      Promise.resolve(input.update),
    );
    const prisma = {
      player: {
        findUnique: vi.fn(() => Promise.resolve({ id: "player_1" })),
      },
      playerMatchStats: {
        findMany: vi.fn(() =>
          Promise.resolve([
            {
              battingRuns: 102,
              battingBalls: 58,
              fours: 10,
              sixes: 5,
              battingOut: false,
              bowlingBalls: 24,
              bowlingRuns: 20,
              bowlingWickets: 3,
              catches: 1,
              runOuts: 0,
              stumpings: 0,
            },
            {
              battingRuns: 53,
              battingBalls: 40,
              fours: 4,
              sixes: 2,
              battingOut: true,
              bowlingBalls: 18,
              bowlingRuns: 22,
              bowlingWickets: 2,
              catches: 0,
              runOuts: 1,
              stumpings: 0,
            },
          ]),
        ),
      },
      playerCareerStats: { upsert },
    } as unknown as PrismaService;
    const service = new StatsService(prisma);

    await service.rebuildCareerStats("player_1");

    const upsertCall = upsert.mock.calls[0]?.[0] as
      | {
          where: Record<string, unknown>;
          update: Record<string, unknown>;
          create: Record<string, unknown>;
        }
      | undefined;
    expect(upsertCall?.where).toEqual({ playerId: "player_1" });
    expect(upsertCall?.update).toMatchObject({
      matches: 2,
      battingInnings: 2,
      runs: 155,
      balls: 98,
      highestScore: 102,
      notOuts: 1,
      fifties: 1,
      hundreds: 1,
      fours: 14,
      sixes: 7,
      bowlingInnings: 2,
      bowlingBalls: 42,
      bowlingRuns: 42,
      bowlingWickets: 5,
      bestBowlingWickets: 3,
      bestBowlingRuns: 20,
      catches: 1,
      runOuts: 1,
      stumpings: 0,
    });
    expect(upsertCall?.create).toMatchObject({
      playerId: "player_1",
      runs: 155,
      bowlingWickets: 5,
    });
  });
});
