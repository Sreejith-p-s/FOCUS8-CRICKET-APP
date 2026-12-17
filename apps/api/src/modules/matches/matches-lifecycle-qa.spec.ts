import { BadRequestException, ConflictException } from "@nestjs/common";
import { MatchStatus, UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import type { StatsService } from "../stats/stats.service";
import { MatchesService } from "./matches.service";

const organizer = {
  id: "org_1",
  email: "org@example.com",
  role: UserRole.ORGANIZER,
};

describe("MatchesService lifecycle QA fixes", () => {
  it("M02: blocks editing a LIVE match and merges rulesProfile overrides cleanly while READY", async () => {
    const updatedArgs: Array<Record<string, unknown>> = [];
    const prismaLive = {
      match: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "m1",
            status: MatchStatus.LIVE,
            overs: 7,
            rulesProfile: { ballsPerOver: 6, maxOvers: 7, playersPerSide: 8 },
            teamAId: "a",
            teamBId: "b",
            createdById: "org_1",
            scorerId: "sc_1",
            teamA: { id: "a", name: "A" },
            teamB: { id: "b", name: "B" },
            scorer: null,
            players: [],
            innings: [],
            matchState: null,
          }),
        ),
      },
    } as unknown as PrismaService;

    const liveService = new MatchesService(prismaLive, {
      finalizeMatchStats: vi.fn(),
    } as unknown as StatsService);

    await expect(liveService.update("m1", { overs: 10 })).rejects.toThrow(
      ConflictException,
    );

    const prismaReady = {
      match: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "m1",
            status: MatchStatus.READY,
            overs: 7,
            rulesProfile: {
              ballsPerOver: 6,
              maxOvers: 7,
              playersPerSide: 8,
              widePenalty: 1,
            },
            teamAId: "a",
            teamBId: "b",
            createdById: "org_1",
            scorerId: "sc_1",
            teamA: { id: "a", name: "A" },
            teamB: { id: "b", name: "B" },
            scorer: null,
            players: [],
            innings: [],
            matchState: null,
          }),
        ),
        update: vi.fn((args: { data: Record<string, unknown> }) => {
          updatedArgs.push(args.data);
          return Promise.resolve({ id: "m1", ...args.data });
        }),
      },
    } as unknown as PrismaService;

    const readyService = new MatchesService(prismaReady, {
      finalizeMatchStats: vi.fn(),
    } as unknown as StatsService);

    await readyService.update("m1", {
      overs: 10,
      rulesProfile: {
        maxOversPerBowler: 2,
        allowConsecutiveOvers: true,
      },
    });

    expect(updatedArgs[0]?.overs).toBe(10);
    expect(updatedArgs[0]?.rulesProfile).toMatchObject({
      widePenalty: 1,
      maxOvers: 10,
      maxOversPerBowler: 2,
      allowConsecutiveOvers: true,
    });
  });

  it("M04 & M05 & pause/resume: increments scorerEpoch on transfer, finalizes/reopens with audit trail, and pauses/resumes LIVE matches", async () => {
    const finalizeMatchStats = vi.fn(() => Promise.resolve());
    const matchUpdates: Array<Record<string, unknown>> = [];
    const auditLogs: Array<Record<string, unknown>> = [];
    const matchStateUpdates: Array<Record<string, unknown>> = [];

    let currentStatus: MatchStatus = MatchStatus.READY;
    const tx = {
      $queryRaw: vi.fn(() => Promise.resolve([])),
      user: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "scorer_2",
            role: UserRole.SCORER,
            name: "Second Scorer",
            email: "s2@example.com",
          }),
        ),
      },
      match: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "m1",
            status: currentStatus,
            scorerId: "scorer_1",
            scorerEpoch: 2,
            publishedRevision: 1,
            resultMessage: null,
            teamAId: "a",
            teamBId: "b",
            overs: 7,
            rulesProfile: { playersPerSide: 8, lastManBatting: false },
            teamA: { id: "a", name: "Alpha" },
            teamB: { id: "b", name: "Beta" },
            innings: [
              {
                id: "i1",
                inningsNumber: 1,
                battingTeamId: "a",
                bowlingTeamId: "b",
              },
              {
                id: "i2",
                inningsNumber: 2,
                battingTeamId: "b",
                bowlingTeamId: "a",
              },
            ],
            matchState: null,
            players: [],
            scorer: null,
          }),
        ),
        update: vi.fn((args: { data: Record<string, unknown> }) => {
          matchUpdates.push(args.data);
          if (args.data.status) {
            currentStatus = args.data.status as MatchStatus;
          }
          return Promise.resolve({ id: "m1", ...args.data });
        }),
      },
      ballEvent: {
        findMany: vi.fn(() =>
          Promise.resolve([
            {
              id: "ev_i1",
              matchId: "m1",
              inningsId: "i1",
              sequenceNumber: 1,
              deliveryOrder: 1,
              strikerId: "p1",
              nonStrikerId: "p2",
              bowlerId: "b1",
              runsBatter: 6,
              extrasRuns: 0,
              extrasType: null,
              associatedExtrasType: null,
              associatedExtrasRuns: 0,
              newBatterId: null,
              isLegalBall: true,
              wicketType: null,
              outPlayerId: null,
              fielderId: null,
              isVoided: false,
              createdById: "scorer_1",
              createdAt: new Date("2026-07-08T00:00:00.000Z"),
            },
            {
              id: "ev_i2",
              matchId: "m1",
              inningsId: "i2",
              sequenceNumber: 1,
              deliveryOrder: 1,
              strikerId: "p3",
              nonStrikerId: "p4",
              bowlerId: "b2",
              runsBatter: 4,
              extrasRuns: 0,
              extrasType: null,
              associatedExtrasType: null,
              associatedExtrasRuns: 0,
              newBatterId: null,
              isLegalBall: true,
              wicketType: null,
              outPlayerId: null,
              fielderId: null,
              isVoided: false,
              createdById: "scorer_1",
              createdAt: new Date("2026-07-08T00:05:00.000Z"),
            },
          ]),
        ),
      },
      matchState: {
        updateMany: vi.fn((args: { data: Record<string, unknown> }) => {
          matchStateUpdates.push(args.data);
          return Promise.resolve({ count: 1 });
        }),
      },
      auditLog: {
        create: vi.fn((args: { data: Record<string, unknown> }) => {
          auditLogs.push(args.data);
          return Promise.resolve({});
        }),
      },
    };

    const prisma = {
      ...tx,
      $transaction: vi.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new MatchesService(prisma, {
      finalizeMatchStats,
    } as unknown as StatsService);

    await service.assignScorer("m1", { scorerId: "scorer_2" }, organizer.id);
    expect(matchUpdates[0]).toMatchObject({
      scorerId: "scorer_2",
      scorerEpoch: { increment: 1 },
    });
    expect(auditLogs[0]?.action).toBe("ASSIGN_SCORER");

    currentStatus = MatchStatus.LIVE;
    await service.pause("m1", organizer, "Rain break");
    expect(currentStatus).toBe(MatchStatus.PAUSED);

    await service.resume("m1", organizer);
    expect(currentStatus).toBe(MatchStatus.LIVE);

    currentStatus = MatchStatus.PROVISIONAL;
    await service.finalize("m1", organizer);
    expect(currentStatus).toBe(MatchStatus.FINAL);
    expect(matchUpdates.at(-1)?.resultMessage).toBe("Alpha won by 2 runs");
    expect(finalizeMatchStats).toHaveBeenCalledWith("m1", organizer.id);

    await expect(service.reopen("m1", organizer, "a")).rejects.toThrow(
      BadRequestException,
    );

    await service.reopen("m1", organizer, "Correct wide penalty");
    expect(currentStatus).toBe(MatchStatus.PROVISIONAL);
    expect(auditLogs.some((log) => log.action === "MATCH_PAUSED")).toBe(true);
    expect(auditLogs.some((log) => log.action === "MATCH_RESUMED")).toBe(true);
    expect(auditLogs.some((log) => log.action === "FINALIZE_MATCH")).toBe(true);
    expect(auditLogs.some((log) => log.action === "REOPEN_MATCH")).toBe(true);
    expect(matchStateUpdates).toEqual([{ status: MatchStatus.FINAL }]);
  });
});
