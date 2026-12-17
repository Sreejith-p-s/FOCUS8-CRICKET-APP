import { ConflictException } from "@nestjs/common";
import { ExtrasType, MatchStatus, UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import type { LiveScoreService } from "../live-score/live-score.service";
import { ScoringService } from "./scoring.service";
import { createHash } from "node:crypto";

const liveScoreService = {
  emitMatchUpdate: vi.fn(() => Promise.resolve()),
  publishOutbox: vi.fn(() => Promise.resolve()),
} as unknown as LiveScoreService;

function nonLivePrisma(): PrismaService {
  const client = {
    scoringCommand: { findUnique: vi.fn().mockResolvedValue(null) },
    $queryRaw: vi.fn(() => Promise.resolve([])),
    match: {
      findUnique: vi.fn(() =>
        Promise.resolve({
          id: "match_1",
          status: MatchStatus.READY,
          rulesProfile: { ballsPerOver: 6, maxOvers: 10, playersPerSide: 8 },
          overs: 10,
        }),
      ),
    },
    innings: {
      findUnique: vi.fn(() =>
        Promise.resolve({
          id: "innings_1",
          inningsNumber: 1,
          battingTeamId: "team_a",
          bowlingTeamId: "team_b",
          target: null,
          status: "LIVE",
          matchId: "match_1",
        }),
      ),
    },
    matchState: {
      findUnique: vi.fn(() => Promise.resolve({})),
    },
  };
  return {
    ...client,
    $transaction: vi.fn((fn: (tx: typeof client) => Promise<unknown>) =>
      fn(client),
    ),
  } as unknown as PrismaService;
}

function scorecardPrisma(): PrismaService {
  return {
    match: {
      findUnique: vi.fn(() =>
        Promise.resolve({
          rulesProfile: { ballsPerOver: 6, maxOvers: 10, playersPerSide: 8 },
          overs: 10,
        }),
      ),
    },
    ballEvent: {
      findMany: vi.fn(() =>
        Promise.resolve([
          {
            id: "ball_1",
            matchId: "match_1",
            inningsId: "innings_1",
            sequenceNumber: 1,
            strikerId: "p1",
            nonStrikerId: "p2",
            bowlerId: "p9",
            runsBatter: 4,
            extrasType: null,
            extrasRuns: 0,
            isLegalBall: true,
            wicketType: null,
            outPlayerId: null,
            fielderId: null,
            createdById: "scorer_1",
            createdAt: new Date("2026-07-08T00:00:00.000Z"),
            isVoided: false,
          },
          {
            id: "ball_2",
            matchId: "match_1",
            inningsId: "innings_1",
            sequenceNumber: 2,
            strikerId: "",
            nonStrikerId: "",
            bowlerId: "p9",
            runsBatter: 0,
            extrasType: ExtrasType.WIDE,
            extrasRuns: 1,
            isLegalBall: false,
            wicketType: null,
            outPlayerId: null,
            fielderId: null,
            createdById: "scorer_1",
            createdAt: new Date("2026-07-08T00:01:00.000Z"),
            isVoided: false,
          },
        ]),
      ),
    },
  } as unknown as PrismaService;
}

describe("ScoringService", () => {
  it("returns a committed retry without writing another ball", async () => {
    const dto = {
      commandId: "00000000-0000-4000-8000-000000000003",
      inningsId: "i",
      strikerId: "a",
      nonStrikerId: "b",
      bowlerId: "c",
      runsBatter: 1,
      extrasRuns: 0,
    };
    const payloadHash = createHash("sha256")
      .update(
        JSON.stringify({
          inningsId: "i",
          strikerId: "a",
          nonStrikerId: "b",
          bowlerId: "c",
          runsBatter: 1,
          extrasType: null,
          extrasRuns: 0,
          associatedExtrasType: null,
          associatedExtrasRuns: 0,
          newBatterId: null,
          wicket: null,
        }),
      )
      .digest("hex");
    const response = {
      savedEvent: { id: "existing" },
      result: {
        nextState: { score: 1, isInningsComplete: false },
        normalizedEvent: { wicket: null },
        displayEvent: "1",
      },
    };
    const client = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      scoringCommand: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ actorId: "u", payloadHash, response }),
      },
      ballEvent: { create: vi.fn() },
    };
    const prisma = {
      $transaction: (fn: (tx: typeof client) => Promise<unknown>) => fn(client),
    } as unknown as PrismaService;
    const service = new ScoringService(prisma, liveScoreService);
    const result = await service.scoreBall(
      "m",
      { id: "u", email: "u@example.com", role: UserRole.SCORER },
      dto,
    );
    expect(result.event.id).toBe("existing");
    expect(client.ballEvent.create).not.toHaveBeenCalled();
    await expect(
      service.scoreBall(
        "m",
        { id: "u", email: "u@example.com", role: UserRole.SCORER },
        { ...dto, runsBatter: 2 },
      ),
    ).rejects.toThrow("different input");
  });
  it("locks the match before selecting the latest innings delivery for undo", async () => {
    const order: string[] = [];
    const client = {
      $queryRaw: vi.fn(() => {
        order.push("lock");
        return Promise.resolve([]);
      }),
      ballEvent: {
        findFirst: vi.fn(() => {
          order.push("read");
          return Promise.resolve(null);
        }),
      },
    };
    const prisma = {
      $transaction: vi.fn((fn: (tx: typeof client) => Promise<unknown>) =>
        fn(client),
      ),
    } as unknown as PrismaService;
    const service = new ScoringService(prisma, liveScoreService);
    await expect(
      service.undoLastBall("match_1", {
        id: "scorer_1",
        email: "scorer@example.com",
        role: UserRole.SCORER,
      }),
    ).rejects.toThrow("No ball event to undo");
    expect(order).toEqual(["lock", "read"]);
    expect(client.ballEvent.findFirst).toHaveBeenCalledWith({
      where: { matchId: "match_1", isVoided: false },
      orderBy: [
        { innings: { inningsNumber: "desc" } },
        { sequenceNumber: "desc" },
      ],
    });
  });
  it("rejects scoring when match is not live", async () => {
    const service = new ScoringService(nonLivePrisma(), liveScoreService);

    await expect(
      service.scoreBall(
        "match_1",
        {
          id: "scorer_1",
          email: "scorer@example.com",
          role: UserRole.SCORER,
        },
        {
          commandId: "00000000-0000-4000-8000-000000000001",
          inningsId: "innings_1",
          strikerId: "p1",
          nonStrikerId: "p2",
          bowlerId: "p9",
          runsBatter: 1,
          extrasRuns: 0,
        },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it("generates scorecard from stored ball events", async () => {
    const service = new ScoringService(scorecardPrisma(), liveScoreService);

    await expect(service.scorecard("match_1")).resolves.toMatchObject({
      total: 5,
      legalBalls: 1,
      extras: { wides: 1, total: 1 },
    });
  });

  it("scores ball within a transaction and increments sequence number", async () => {
    const txMock = {
      scoringCommand: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({}),
      },
      outboxMessage: {
        create: vi.fn().mockResolvedValue({}),
      },
      match: {
        update: vi.fn().mockResolvedValue({}),
      },
      $queryRaw: vi.fn(() => Promise.resolve([])),
      ballEvent: {
        findFirst: vi.fn(() => Promise.resolve({ sequenceNumber: 3 })),
        create: vi.fn((arg: { data: { sequenceNumber: number } }) =>
          Promise.resolve({ id: "ball_4", ...arg.data, createdAt: new Date() }),
        ),
      },
      matchState: {
        update: vi.fn(() => Promise.resolve({})),
      },
      auditLog: {
        create: vi.fn(() => Promise.resolve({})),
      },
    };

    const contextMock = {
      match: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "match_1",
            status: MatchStatus.LIVE,
            rulesProfile: { ballsPerOver: 6, maxOvers: 10, playersPerSide: 11 },
            overs: 10,
            version: 0,
            scorerEpoch: 0,
          }),
        ),
      },
      innings: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "innings_1",
            inningsNumber: 1,
            battingTeamId: "team_a",
            bowlingTeamId: "team_b",
            target: null,
            status: "LIVE",
            matchId: "match_1",
          }),
        ),
      },
      matchState: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            score: 10,
            wickets: 1,
            legalBalls: 4,
            oversText: "0.4",
            strikerId: "",
            nonStrikerId: "",
            bowlerId: "p9",
            target: null,
            requiredRuns: null,
            ballsRemaining: 56,
          }),
        ),
      },
    };
    const client = {
      ...txMock,
      ...contextMock,
      match: { ...txMock.match, ...contextMock.match },
      matchState: { ...txMock.matchState, ...contextMock.matchState },
    };
    const prismaMock = {
      ...contextMock,
      $transaction: vi.fn((fn: (tx: typeof client) => Promise<unknown>) =>
        fn(client),
      ),
    } as unknown as PrismaService;

    const service = new ScoringService(prismaMock, liveScoreService);
    const result = await service.scoreBall(
      "match_1",
      { id: "scorer_1", email: "scorer@example.com", role: UserRole.SCORER },
      {
        commandId: "00000000-0000-4000-8000-000000000002",
        inningsId: "innings_1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "p9",
        runsBatter: 1,
        extrasRuns: 0,
      },
    );

    expect(result.event.sequenceNumber).toBe(4);
    expect(txMock.$queryRaw).toHaveBeenCalled();
    expect(txMock.ballEvent.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { inningsId: "innings_1" } }),
    );
    expect(txMock.matchState.update).toHaveBeenCalled();
    expect(txMock.auditLog.create).toHaveBeenCalled();
    const updateCalls = txMock.matchState.update.mock.calls as unknown as Array<
      [{ data: Record<string, unknown> }]
    >;
    expect(updateCalls.at(-1)?.[0]?.data).toMatchObject({
      strikerId: "p2",
      nonStrikerId: "p1",
    });
    expect(txMock.match.update).toHaveBeenCalledWith({
      where: { id: "match_1" },
      data: { version: 1 },
    });
  });

  it("automatically completes the match with resultMessage when 2nd innings is all out", async () => {
    const outboxTopics: string[] = [];
    const matchUpdates: Array<Record<string, unknown>> = [];
    const inn2Event = {
      id: "ball_i2_1",
      matchId: "match_1",
      inningsId: "innings_2",
      sequenceNumber: 1,
      deliveryOrder: 1,
      overNumber: 0,
      ballInOver: 1,
      legalBallNumber: 1,
      strikerId: "p3",
      nonStrikerId: "p4",
      bowlerId: "b1",
      runsBatter: 0,
      extrasType: null,
      extrasRuns: 0,
      associatedExtrasType: null,
      associatedExtrasRuns: 0,
      newBatterId: null,
      isLegalBall: true,
      wicketType: "BOWLED",
      outPlayerId: "p3",
      fielderId: null,
      createdById: "scorer_1",
      createdAt: new Date("2026-07-08T00:05:00.000Z"),
      isVoided: false,
    };

    const txMock = {
      $queryRaw: vi.fn(() => Promise.resolve([])),
      scoringCommand: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(() => Promise.resolve({})),
      },
      match: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "match_1",
            status: MatchStatus.LIVE,
            teamAId: "team_a",
            teamBId: "team_b",
            teamA: { name: "Alpha" },
            teamB: { name: "Beta" },
            overs: 7,
            version: 2,
            scorerEpoch: 1,
            rulesProfile: {
              ballsPerOver: 6,
              maxOvers: 7,
              playersPerSide: 9,
              lastManBatting: false,
            },
            innings: [
              { id: "innings_1", inningsNumber: 1, battingTeamId: "team_a" },
              { id: "innings_2", inningsNumber: 2, battingTeamId: "team_b" },
            ],
            players: [
              { teamId: "team_a", playerId: "b1" },
              { teamId: "team_a", playerId: "b2" },
              { teamId: "team_b", playerId: "p3" },
              { teamId: "team_b", playerId: "p4" },
            ],
          }),
        ),
        update: vi.fn((args: { data: Record<string, unknown> }) => {
          matchUpdates.push(args.data);
          return Promise.resolve({});
        }),
      },
      innings: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "innings_2",
            matchId: "match_1",
            inningsNumber: 2,
            battingTeamId: "team_b",
            bowlingTeamId: "team_a",
            target: 11,
            status: "LIVE",
          }),
        ),
        update: vi.fn(() => Promise.resolve({})),
      },
      matchPlayer: {
        findMany: vi.fn(() =>
          Promise.resolve([
            { teamId: "team_a", playerId: "b1" },
            { teamId: "team_a", playerId: "b2" },
            { teamId: "team_b", playerId: "p3" },
            { teamId: "team_b", playerId: "p4" },
          ]),
        ),
      },
      matchState: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            score: 4,
            wickets: 0,
            legalBalls: 0,
            countedBalls: 0,
            oversText: "0.0",
            strikerId: "p3",
            nonStrikerId: "p4",
            bowlerId: "b1",
            target: 11,
            requiredRuns: 7,
            ballsRemaining: 42,
            freeHitPending: false,
            awaitingNewBatter: false,
            vacantEnd: null,
            snapshot: { bowlerBalls: {}, lastOver: [] },
          }),
        ),
        update: vi.fn(() => Promise.resolve({})),
      },
      ballEvent: {
        findFirst: vi.fn(() => Promise.resolve(null)),
        findMany: vi.fn(() =>
          Promise.resolve([
            {
              ...inn2Event,
              id: "ball_i1_1",
              inningsId: "innings_1",
              strikerId: "b1",
              nonStrikerId: "b2",
              bowlerId: "p3",
              runsBatter: 6,
              wicketType: null,
              outPlayerId: null,
            },
            {
              ...inn2Event,
              id: "ball_i1_2",
              inningsId: "innings_1",
              sequenceNumber: 2,
              strikerId: "b1",
              nonStrikerId: "b2",
              bowlerId: "p3",
              runsBatter: 4,
              wicketType: null,
              outPlayerId: null,
            },
            {
              ...inn2Event,
              runsBatter: 4,
              wicketType: null,
              outPlayerId: null,
            },
            inn2Event,
          ]),
        ),
        create: vi.fn(() => Promise.resolve(inn2Event)),
      },
      outboxMessage: {
        create: vi.fn((args: { data: { topic: string } }) => {
          outboxTopics.push(args.data.topic);
          return Promise.resolve({});
        }),
      },
      auditLog: {
        create: vi.fn(() => Promise.resolve({})),
      },
    };

    const prismaMock = {
      ...txMock,
      $transaction: vi.fn((fn: (tx: typeof txMock) => Promise<unknown>) =>
        fn(txMock),
      ),
    } as unknown as PrismaService;

    const service = new ScoringService(prismaMock, liveScoreService);
    const res = await service.scoreBall(
      "match_1",
      { id: "scorer_1", email: "scorer@example.com", role: UserRole.SCORER },
      {
        commandId: "00000000-0000-4000-8000-000000000099",
        inningsId: "innings_2",
        strikerId: "p3",
        nonStrikerId: "p4",
        bowlerId: "b1",
        runsBatter: 0,
        extrasRuns: 0,
        wicket: { type: "BOWLED", outPlayerId: "p3" },
      },
    );

    expect(res.matchState.isInningsComplete).toBe(true);
    expect(res.matchState.awaitingNewBatter).toBe(false);
    expect(outboxTopics).toEqual(["match:completed"]);
    expect(matchUpdates).toContainEqual({
      status: MatchStatus.COMPLETED,
      resultMessage: "Alpha won by 6 runs",
    });
  });

  it("allows manually ending a stuck live innings via endInnings and emits match:innings-ended", async () => {
    const outboxTopics: string[] = [];
    const matchUpdates: Array<Record<string, unknown>> = [];
    const auditActions: string[] = [];

    const txMock = {
      $queryRaw: vi.fn(() => Promise.resolve([])),
      match: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "match_1",
            status: MatchStatus.LIVE,
            rulesProfile: { ballsPerOver: 6, maxOvers: 7, playersPerSide: 9 },
            overs: 7,
            version: 7,
            scorerEpoch: 1,
            matchState: {
              inningsId: "innings_1",
              score: 6,
              wickets: 1,
              legalBalls: 7,
              countedBalls: 7,
              oversText: "1.1",
              strikerId: "p1",
              nonStrikerId: "p2",
              bowlerId: "b1",
              target: null,
              requiredRuns: null,
              ballsRemaining: 35,
              freeHitPending: false,
              awaitingNewBatter: true,
              vacantEnd: "striker",
              snapshot: {
                bowlerBalls: { b1: 7 },
                dismissedBatterIds: ["p1"],
                lastOver: ["W"],
              },
            },
          }),
        ),
        update: vi.fn((args: { data: Record<string, unknown> }) => {
          matchUpdates.push(args.data);
          return Promise.resolve({});
        }),
      },
      innings: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "innings_1",
            inningsNumber: 1,
            battingTeamId: "team_a",
            bowlingTeamId: "team_b",
            target: null,
            status: "LIVE",
            matchId: "match_1",
          }),
        ),
        update: vi.fn(() => Promise.resolve({})),
      },
      matchState: {
        update: vi.fn(() => Promise.resolve({})),
      },
      outboxMessage: {
        create: vi.fn((args: { data: { topic: string } }) => {
          outboxTopics.push(args.data.topic);
          return Promise.resolve({});
        }),
      },
      auditLog: {
        create: vi.fn((args: { data: { action: string } }) => {
          auditActions.push(args.data.action);
          return Promise.resolve({});
        }),
      },
    };

    const prismaMock = {
      ...txMock,
      $transaction: vi.fn((fn: (tx: typeof txMock) => Promise<unknown>) =>
        fn(txMock),
      ),
    } as unknown as PrismaService;

    const service = new ScoringService(prismaMock, liveScoreService);
    const result = await service.endInnings(
      "match_1",
      { id: "scorer_1", email: "scorer@example.com", role: UserRole.SCORER },
      {
        reason: "No eligible incoming batsmen remaining",
        expectedVersion: 7,
        scorerEpoch: 1,
      },
    );

    expect(result.status).toBe(MatchStatus.INNINGS_BREAK);
    expect(result.matchState.isInningsComplete).toBe(true);
    expect(result.matchState.awaitingNewBatter).toBe(false);
    expect(result.matchVersion).toBe(8);
    expect(outboxTopics).toEqual(["match:innings-ended"]);
    expect(auditActions).toContain("END_INNINGS");
    expect(matchUpdates).toContainEqual({ status: MatchStatus.INNINGS_BREAK });
  });
});
