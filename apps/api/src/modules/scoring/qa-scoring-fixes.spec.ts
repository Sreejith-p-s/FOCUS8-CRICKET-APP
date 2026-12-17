import { ConflictException } from "@nestjs/common";
import {
  CorrectionType,
  ExtrasType,
  MatchStatus,
  UserRole,
  type BallEvent as PrismaBallEvent,
} from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import type { LiveScoreService } from "../live-score/live-score.service";
import {
  dbEventToCore,
  dtoToCoreEvent,
  sortBallEvents,
  stateSnapshotJson,
} from "./event-mapper";
import { ScoringService } from "./scoring.service";

const liveScoreServiceMock = {
  emitMatchUpdate: vi.fn(() => Promise.resolve()),
  publishOutbox: vi.fn(() => Promise.resolve()),
} as unknown as LiveScoreService;

function makeDbEvent(
  overrides: Partial<PrismaBallEvent> = {},
): PrismaBallEvent {
  return {
    id: "ball_1",
    matchId: "match_1",
    inningsId: "inn_1",
    sequenceNumber: 1,
    deliveryOrder: 1,
    overNumber: 1,
    ballInOver: 1,
    legalBallNumber: 1,
    strikerId: "p1",
    nonStrikerId: "p2",
    bowlerId: "b1",
    runsBatter: 0,
    extrasType: null,
    extrasRuns: 0,
    associatedExtrasType: null,
    associatedExtrasRuns: 0,
    newBatterId: null,
    isLegalBall: true,
    rawInput: {},
    wicketType: null,
    outPlayerId: null,
    fielderId: null,
    isVoided: false,
    voidedByEventId: null,
    createdById: "scorer_1",
    createdAt: new Date("2026-07-08T00:00:00.000Z"),
    ...overrides,
  };
}

describe("event-mapper helpers", () => {
  it("preserves associatedExtras and newBatterId across DTO and DB mappings", () => {
    const coreFromDto = dtoToCoreEvent({
      commandId: "00000000-0000-0000-0000-000000000001",
      inningsId: "inn_1",
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
      runsBatter: 0,
      extrasType: ExtrasType.NO_BALL,
      extrasRuns: 1,
      associatedExtrasType: ExtrasType.BYE,
      associatedExtrasRuns: 2,
      newBatterId: "p3",
      wicket: null,
    });

    expect(coreFromDto.associatedExtrasType).toBe("BYE");
    expect(coreFromDto.associatedExtrasRuns).toBe(2);
    expect(coreFromDto.newBatterId).toBe("p3");

    const coreFromDb = dbEventToCore(
      makeDbEvent({
        extrasType: ExtrasType.NO_BALL,
        extrasRuns: 1,
        associatedExtrasType: ExtrasType.LEG_BYE,
        associatedExtrasRuns: 1,
        newBatterId: "p4",
      }),
    );

    expect(coreFromDb.associatedExtrasType).toBe("LEG_BYE");
    expect(coreFromDb.associatedExtrasRuns).toBe(1);
    expect(coreFromDb.newBatterId).toBe("p4");
  });

  it("sorts ball events by deliveryOrder then sequenceNumber and snapshots dismissal arrays", () => {
    const sorted = sortBallEvents([
      { id: "e_edited", sequenceNumber: 3, deliveryOrder: 1 },
      { id: "e_second", sequenceNumber: 2, deliveryOrder: 2 },
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["e_edited", "e_second"]);

    const snapshot = stateSnapshotJson({
      inningsNumber: 1,
      battingTeamId: "team_a",
      bowlingTeamId: "team_b",
      score: 10,
      wickets: 1,
      legalBalls: 3,
      countedBalls: 3,
      oversText: "0.3",
      strikerId: "p3",
      nonStrikerId: "p2",
      bowlerId: "b1",
      freeHitPending: false,
      awaitingNewBatter: false,
      vacantEnd: null,
      bowlerBalls: { b1: 3 },
      dismissedBatterIds: ["p1"],
      retiredHurtBatterIds: ["p4"],
      status: "LIVE",
      isInningsComplete: false,
      lastOver: ["W", "1"],
    }) as Record<string, unknown>;

    expect(snapshot.dismissedBatterIds).toEqual(["p1"]);
    expect(snapshot.retiredHurtBatterIds).toEqual(["p4"]);
  });
});

describe("ScoringService QA fixes", () => {
  it("E01/E02: previewCorrection flags conflict, STRICT correctBall throws ConflictException, and REALIGN_STRIKE preserves deliveryOrder and increments version", async () => {
    const ball1 = makeDbEvent({
      id: "b1",
      sequenceNumber: 1,
      deliveryOrder: 1,
      runsBatter: 0,
    });
    const ball2 = makeDbEvent({
      id: "b2",
      sequenceNumber: 2,
      deliveryOrder: 2,
      runsBatter: 4,
    });

    const createdBalls: Array<Record<string, unknown>> = [];
    const updatedBalls: Array<Record<string, unknown>> = [];
    const matchUpdates: Array<Record<string, unknown>> = [];

    const tx = {
      $queryRaw: vi.fn(() => Promise.resolve([])),
      ballEvent: {
        findFirst: vi.fn(() => Promise.resolve(ball1)),
        findMany: vi.fn(() => {
          if (createdBalls.length === 0) return Promise.resolve([ball1, ball2]);
          const voidedReplaced = {
            ...ball1,
            id: "b1_new",
            sequenceNumber: 3,
            deliveryOrder: 1,
            runsBatter: 1,
          };
          const alignedBall2 = {
            ...ball2,
            strikerId: "p2",
            nonStrikerId: "p1",
          };
          return Promise.resolve([voidedReplaced, alignedBall2]);
        }),
        aggregate: vi.fn(() =>
          Promise.resolve({ _max: { sequenceNumber: 2 } }),
        ),
        create: vi.fn((args: { data: Record<string, unknown> }) => {
          createdBalls.push(args.data);
          return Promise.resolve({ id: "b1_new", ...args.data });
        }),
        update: vi.fn(
          (args: { where: { id: string }; data: Record<string, unknown> }) => {
            updatedBalls.push(args);
            return Promise.resolve({ id: args.where.id, ...args.data });
          },
        ),
      },
      match: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "match_1",
            status: MatchStatus.LIVE,
            overs: 7,
            version: 5,
            scorerEpoch: 1,
            rulesProfile: {
              ballsPerOver: 6,
              maxOvers: 7,
              playersPerSide: 8,
            },
          }),
        ),
        update: vi.fn((args: { data: Record<string, unknown> }) => {
          matchUpdates.push(args.data);
          return Promise.resolve({ id: "match_1", ...args.data });
        }),
      },
      innings: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "inn_1",
            matchId: "match_1",
            inningsNumber: 1,
            battingTeamId: "team_a",
            bowlingTeamId: "team_b",
            target: null,
            status: "LIVE",
          }),
        ),
        findFirst: vi.fn(() =>
          Promise.resolve({
            id: "inn_1",
            matchId: "match_1",
            inningsNumber: 1,
            battingTeamId: "team_a",
            bowlingTeamId: "team_b",
            target: null,
            status: "LIVE",
          }),
        ),
        update: vi.fn(() => Promise.resolve({})),
      },
      matchPlayer: {
        findMany: vi.fn(() => Promise.resolve([])),
      },
      matchState: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            matchId: "match_1",
            score: 4,
            wickets: 0,
            legalBalls: 2,
            countedBalls: 2,
            oversText: "0.2",
            strikerId: "p1",
            nonStrikerId: "p2",
            bowlerId: "b1",
            target: null,
            requiredRuns: null,
            ballsRemaining: 40,
            freeHitPending: false,
            awaitingNewBatter: false,
            vacantEnd: null,
            snapshot: { lastOver: ["0", "4"] },
          }),
        ),
        upsert: vi.fn(() => Promise.resolve({})),
        update: vi.fn(() => Promise.resolve({})),
      },
      correctionEvent: {
        findMany: vi.fn(() => Promise.resolve([])),
        create: vi.fn(() => Promise.resolve({ id: "corr_1" })),
      },
      auditLog: { create: vi.fn(() => Promise.resolve({})) },
      outboxMessage: { create: vi.fn(() => Promise.resolve({})) },
    };

    const prisma = {
      ...tx,
      $transaction: vi.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new ScoringService(prisma, liveScoreServiceMock);
    const dto = {
      commandId: "00000000-0000-0000-0000-000000000002",
      targetEventId: "b1",
      inningsId: "inn_1",
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
      runsBatter: 1,
      extrasType: null,
      extrasRuns: 0,
      wicket: null,
      expectedVersion: 5,
      scorerEpoch: 1,
    };

    const preview = await service.previewCorrection("match_1", dto);
    expect(preview.hasConflicts).toBe(true);
    expect(preview.conflicts[0]?.kind).toBe("STRIKE_MISMATCH");

    await expect(
      service.correctBall(
        "match_1",
        { id: "scorer_1", email: "s@example.com", role: UserRole.SCORER },
        dto,
      ),
    ).rejects.toThrow(ConflictException);

    const realigned = await service.correctBall(
      "match_1",
      { id: "scorer_1", email: "s@example.com", role: UserRole.SCORER },
      { ...dto, resolutionMode: "REALIGN_STRIKE" },
    );

    expect(createdBalls[0]?.deliveryOrder).toBe(1);
    expect(
      updatedBalls.some((u) => (u.where as { id: string }).id === "b2"),
    ).toBe(true);
    expect(matchUpdates.some((u) => u.version === 6)).toBe(true);
    expect(realigned.matchVersion).toBe(6);
  });

  it("E02 & E03: undoLastBall voids latest delivery by deliveryOrder (not raw sequenceNumber) and swapStrike logs SWAP_STRIKE", async () => {
    const voidedIds: string[] = [];
    const createdCorrections: Array<Record<string, unknown>> = [];
    const matchStateUpdates: Array<Record<string, unknown>> = [];

    const correctedEarlierSlot = {
      ...makeDbEvent({
        id: "slot_1_edited",
        sequenceNumber: 9,
        deliveryOrder: 1,
        runsBatter: 1,
      }),
      innings: { inningsNumber: 1 },
    };
    const latestSlot = {
      ...makeDbEvent({
        id: "slot_2_latest",
        sequenceNumber: 2,
        deliveryOrder: 2,
        strikerId: "p2",
        nonStrikerId: "p1",
        runsBatter: 4,
      }),
      innings: { inningsNumber: 1 },
    };

    let activeEvents = [correctedEarlierSlot, latestSlot];

    const tx = {
      $queryRaw: vi.fn(() => Promise.resolve([])),
      ballEvent: {
        findMany: vi.fn(() => Promise.resolve(activeEvents)),
        findFirst: vi.fn(() =>
          Promise.resolve({ deliveryOrder: 1, sequenceNumber: 9 }),
        ),
        update: vi.fn((args: { where: { id: string } }) => {
          voidedIds.push(args.where.id);
          activeEvents = activeEvents.filter((e) => e.id !== args.where.id);
          return Promise.resolve({ id: args.where.id, isVoided: true });
        }),
      },
      match: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "match_1",
            status: MatchStatus.LIVE,
            overs: 7,
            version: 10,
            scorerEpoch: 2,
            rulesProfile: { ballsPerOver: 6, maxOvers: 7, playersPerSide: 8 },
            matchState: {
              matchId: "match_1",
              inningsId: "inn_1",
              strikerId: "p2",
              nonStrikerId: "p1",
              snapshot: { strikerId: "p2", nonStrikerId: "p1" },
            },
          }),
        ),
        update: vi.fn(() => Promise.resolve({})),
      },
      innings: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "inn_1",
            matchId: "match_1",
            inningsNumber: 1,
            battingTeamId: "team_a",
            bowlingTeamId: "team_b",
            target: null,
            status: "LIVE",
          }),
        ),
        update: vi.fn(() => Promise.resolve({})),
      },
      matchPlayer: {
        findMany: vi.fn(() => Promise.resolve([])),
      },
      matchState: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            matchId: "match_1",
            inningsId: "inn_1",
            score: 5,
            wickets: 0,
            legalBalls: 2,
            countedBalls: 2,
            oversText: "0.2",
            strikerId: "p2",
            nonStrikerId: "p1",
            bowlerId: "b1",
            target: null,
            requiredRuns: null,
            ballsRemaining: 40,
            freeHitPending: false,
            awaitingNewBatter: false,
            vacantEnd: null,
            snapshot: {
              strikerId: "p2",
              nonStrikerId: "p1",
              lastOver: ["1", "4"],
            },
          }),
        ),
        upsert: vi.fn(() => Promise.resolve({})),
        update: vi.fn((args: { data: Record<string, unknown> }) => {
          matchStateUpdates.push(args.data);
          return Promise.resolve({});
        }),
      },
      correctionEvent: {
        findMany: vi.fn(() => Promise.resolve([])),
        create: vi.fn((args: { data: Record<string, unknown> }) => {
          createdCorrections.push(args.data);
          return Promise.resolve({ id: "corr_2", ...args.data });
        }),
      },
      auditLog: { create: vi.fn(() => Promise.resolve({})) },
      outboxMessage: { create: vi.fn(() => Promise.resolve({})) },
    };

    const prisma = {
      ...tx,
      $transaction: vi.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new ScoringService(prisma, liveScoreServiceMock);

    const undone = await service.undoLastBall(
      "match_1",
      { id: "scorer_1", email: "s@example.com", role: UserRole.SCORER },
      { expectedVersion: 10, scorerEpoch: 2 },
    );

    expect(voidedIds).toEqual(["slot_2_latest"]);
    expect(undone.matchVersion).toBe(11);

    const swapped = await service.swapStrike(
      "match_1",
      { id: "scorer_1", email: "s@example.com", role: UserRole.SCORER },
      "Crossed before catch law",
    );

    expect(swapped.strikerId).toBe("p1");
    expect(swapped.nonStrikerId).toBe("p2");
    expect(
      createdCorrections.some((c) => c.type === CorrectionType.SWAP_STRIKE),
    ).toBe(true);
    expect(matchStateUpdates[0]?.strikerId).toBe("p2");
    expect(matchStateUpdates.at(-1)?.strikerId).toBe("p1");
  });
});
