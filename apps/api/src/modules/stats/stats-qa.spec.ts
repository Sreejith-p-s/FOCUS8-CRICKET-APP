import { MatchStatus, UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { StatsService } from "./stats.service";

describe("StatsService QA fixes", () => {
  it("M03: finalizes stats for non-active MatchPlayers with resultRevision and includes FINAL matches in career rebuild", async () => {
    const upsertedMatchStats: Array<{
      playerId: string;
      resultRevision: number;
      battingRuns: number;
      teamId?: string | undefined;
    }> = [];
    const findManyCalls: Array<Record<string, unknown>> = [];
    const careerUpserts: Array<Record<string, unknown>> = [];

    const tx = {
      playerMatchStats: {
        updateMany: vi.fn(() => Promise.resolve({ count: 0 })),
        upsert: vi.fn((args: { create: Record<string, unknown> }) => {
          upsertedMatchStats.push({
            playerId: String(args.create.playerId),
            resultRevision: Number(args.create.resultRevision),
            battingRuns: Number(args.create.battingRuns),
            teamId:
              typeof args.create.teamId === "string"
                ? args.create.teamId
                : undefined,
          });
          return Promise.resolve(args.create);
        }),
      },
      auditLog: {
        create: vi.fn(() => Promise.resolve({})),
      },
    };

    const prisma = {
      match: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "match_1",
            status: MatchStatus.FINAL,
            overs: 7,
            rulesProfile: { ballsPerOver: 6, maxOvers: 7, playersPerSide: 8 },
            publishedRevision: 2,
          }),
        ),
      },
      ballEvent: {
        findMany: vi.fn(() =>
          Promise.resolve([
            {
              id: "ev_1",
              matchId: "match_1",
              inningsId: "inn_1",
              sequenceNumber: 1,
              deliveryOrder: 1,
              strikerId: "p1",
              nonStrikerId: "p2",
              bowlerId: "b1",
              runsBatter: 6,
              extrasType: null,
              extrasRuns: 0,
              associatedExtrasType: null,
              associatedExtrasRuns: 0,
              newBatterId: null,
              isLegalBall: true,
              wicketType: null,
              outPlayerId: null,
              fielderId: null,
              isVoided: false,
              voidedByEventId: null,
              createdById: "scorer_1",
              createdAt: new Date("2026-07-08T00:00:00.000Z"),
            },
          ]),
        ),
      },
      matchPlayer: {
        findMany: vi.fn(() =>
          Promise.resolve([
            { playerId: "p1", teamId: "team_a" },
            { playerId: "p2", teamId: "team_a" },
            { playerId: "p_unused", teamId: "team_a" },
            { playerId: "b1", teamId: "team_b" },
          ]),
        ),
      },
      player: {
        findUnique: vi.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve({ id: where.id }),
        ),
      },
      playerMatchStats: {
        findMany: vi.fn((args: Record<string, unknown>) => {
          findManyCalls.push(args);
          return Promise.resolve([]);
        }),
      },
      playerCareerStats: {
        upsert: vi.fn((args: { update: Record<string, unknown> }) => {
          careerUpserts.push(args.update);
          return Promise.resolve(args.update);
        }),
      },
      $transaction: vi.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new StatsService(prisma);
    await service.finalizeMatchStats("match_1", UserRole.ORGANIZER);

    const unused = upsertedMatchStats.find((s) => s.playerId === "p_unused");
    expect(unused).toBeDefined();
    expect(unused?.battingRuns).toBe(0);
    expect(unused?.resultRevision).toBe(2);
    expect(unused?.teamId).toBe("team_a");

    expect(
      findManyCalls.some((call) => {
        const where = call.where as {
          match?: { status?: { in?: MatchStatus[] } };
        };
        return where?.match?.status?.in?.includes(MatchStatus.FINAL) ?? false;
      }),
    ).toBe(true);
    expect(careerUpserts).toHaveLength(4);
  });

  it("M06: ranks 2/0 best bowling accurately ahead of 2/5", async () => {
    const upsert = vi.fn((args: { update: Record<string, unknown> }) =>
      Promise.resolve(args.update),
    );
    const prisma = {
      player: {
        findUnique: vi.fn(() => Promise.resolve({ id: "b1" })),
      },
      playerMatchStats: {
        findMany: vi.fn(() =>
          Promise.resolve([
            {
              battingRuns: 0,
              battingBalls: 0,
              fours: 0,
              sixes: 0,
              battingOut: false,
              bowlingBalls: 12,
              bowlingRuns: 5,
              bowlingWickets: 2,
              catches: 0,
              runOuts: 0,
              stumpings: 0,
            },
            {
              battingRuns: 0,
              battingBalls: 0,
              fours: 0,
              sixes: 0,
              battingOut: false,
              bowlingBalls: 6,
              bowlingRuns: 0,
              bowlingWickets: 2,
              catches: 0,
              runOuts: 0,
              stumpings: 0,
            },
          ]),
        ),
      },
      playerCareerStats: { upsert },
    } as unknown as PrismaService;

    const service = new StatsService(prisma);
    await service.rebuildCareerStats("b1");

    const callArg = upsert.mock.calls[0]?.[0] as
      { update?: Record<string, unknown> } | undefined;
    expect(callArg?.update).toMatchObject({
      bestBowlingWickets: 2,
      bestBowlingRuns: 0,
    });
  });
});
