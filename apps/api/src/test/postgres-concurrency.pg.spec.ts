import "reflect-metadata";

import {
  ConflictException,
  ForbiddenException,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  CorrectionType,
  ExtrasType,
  MatchStatus,
  MatchVisibility,
  PrismaClient,
  TossDecision,
  UserRole,
} from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { MatchAccessGuard } from "../common/guards/match-access.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import type { AuthenticatedRequest } from "../common/types/authenticated-request";
import type { PrismaService } from "../database/prisma.service";
import type { LiveScoreGateway } from "../modules/live-score/live-score.gateway";
import { LiveScoreService } from "../modules/live-score/live-score.service";
import { MatchesService } from "../modules/matches/matches.service";
import { ScoringService } from "../modules/scoring/scoring.service";
import { StatsService } from "../modules/stats/stats.service";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/cricket_scorer_test?schema=public";

describe("PostgreSQL transactions, concurrency, rollback, replay, and RBAC", () => {
  let prisma: PrismaClient;
  let scoringService: ScoringService;
  let matchesService: MatchesService;
  let liveScoreService: LiveScoreService;

  const ids = {
    admin: "pg_admin_1",
    organizer: "pg_org_1",
    otherOrg: "pg_org_2",
    scorer: "pg_scorer_1",
    otherScorer: "pg_scorer_2",
    playerUser: "pg_player_1",
    captainUser: "pg_captain_1",
    teamA: "pg_team_a",
    teamB: "pg_team_b",
    p1: "pg_p1",
    p2: "pg_p2",
    p3: "pg_p3",
    b1: "pg_b1",
    b2: "pg_b2",
    matchId: "pg_match_1",
    matchCode: "PG-TEST-2026-001",
    inningsId: "",
  };

  beforeAll(async () => {
    prisma = new PrismaClient({
      datasources: { db: { url: TEST_DB_URL } },
    });
    await prisma.$connect();

    // Clean isolated test database tables in dependency order
    await prisma.auditLog.deleteMany();
    await prisma.outboxMessage.deleteMany();
    await prisma.scoringCommand.deleteMany();
    await prisma.correctionEvent.deleteMany();
    await prisma.ballEvent.deleteMany();
    await prisma.playerMatchStats.deleteMany();
    await prisma.playerCareerStats.deleteMany();
    await prisma.matchState.deleteMany();
    await prisma.innings.deleteMany();
    await prisma.matchPlayer.deleteMany();
    await prisma.match.deleteMany();
    await prisma.teamPlayer.deleteMany();
    await prisma.team.deleteMany();
    await prisma.player.deleteMany();
    await prisma.user.deleteMany();

    await prisma.user.createMany({
      data: [
        {
          id: ids.admin,
          email: "pg-admin@test.local",
          name: "PG Admin",
          passwordHash: "hash",
          role: UserRole.SUPER_ADMIN,
        },
        {
          id: ids.organizer,
          email: "pg-org@test.local",
          name: "PG Org",
          passwordHash: "hash",
          role: UserRole.ORGANIZER,
        },
        {
          id: ids.otherOrg,
          email: "pg-org2@test.local",
          name: "PG Other Org",
          passwordHash: "hash",
          role: UserRole.ORGANIZER,
        },
        {
          id: ids.scorer,
          email: "pg-scorer@test.local",
          name: "PG Scorer",
          passwordHash: "hash",
          role: UserRole.SCORER,
        },
        {
          id: ids.otherScorer,
          email: "pg-scorer2@test.local",
          name: "PG Other Scorer",
          passwordHash: "hash",
          role: UserRole.SCORER,
        },
        {
          id: ids.playerUser,
          email: "pg-player@test.local",
          name: "PG Player",
          passwordHash: "hash",
          role: UserRole.PLAYER,
        },
        {
          id: ids.captainUser,
          email: "pg-captain@test.local",
          name: "PG Captain",
          passwordHash: "hash",
          role: UserRole.TEAM_CAPTAIN,
        },
      ],
    });

    await prisma.team.createMany({
      data: [
        {
          id: ids.teamA,
          name: "PG Strikers",
          shortName: "PGS",
          createdById: ids.organizer,
        },
        {
          id: ids.teamB,
          name: "PG Royals",
          shortName: "PGR",
          createdById: ids.organizer,
        },
      ],
    });

    await prisma.player.createMany({
      data: [
        { id: ids.p1, name: "Batter One" },
        { id: ids.p2, name: "Batter Two" },
        { id: ids.p3, name: "Batter Three" },
        { id: ids.b1, name: "Bowler One" },
        { id: ids.b2, name: "Bowler Two" },
      ],
    });

    await prisma.teamPlayer.createMany({
      data: [
        { teamId: ids.teamA, playerId: ids.p1 },
        { teamId: ids.teamA, playerId: ids.p2 },
        { teamId: ids.teamA, playerId: ids.p3 },
        { teamId: ids.teamB, playerId: ids.b1 },
        { teamId: ids.teamB, playerId: ids.b2 },
      ],
    });

    await prisma.match.create({
      data: {
        id: ids.matchId,
        matchCode: ids.matchCode,
        teamAId: ids.teamA,
        teamBId: ids.teamB,
        createdById: ids.organizer,
        scorerId: ids.scorer,
        overs: 7,
        matchType: "FRIENDLY",
        visibility: MatchVisibility.PUBLIC,
        status: MatchStatus.READY,
        tossWinnerId: ids.teamA,
        tossDecision: TossDecision.BAT,
        rulesProfile: {
          ballsPerOver: 6,
          maxOvers: 7,
          playersPerSide: 11,
          widePenalty: 1,
          noBallPenalty: 1,
          freeHitEnabled: true,
        },
      },
    });

    await prisma.matchPlayer.createMany({
      data: [
        { matchId: ids.matchId, teamId: ids.teamA, playerId: ids.p1 },
        { matchId: ids.matchId, teamId: ids.teamA, playerId: ids.p2 },
        { matchId: ids.matchId, teamId: ids.teamA, playerId: ids.p3 },
        { matchId: ids.matchId, teamId: ids.teamB, playerId: ids.b1 },
        { matchId: ids.matchId, teamId: ids.teamB, playerId: ids.b2 },
      ],
    });

    const gateway = { emitToMatch: vi.fn() } as unknown as LiveScoreGateway;
    const prismaService = prisma as unknown as PrismaService;
    const statsService = new StatsService(prismaService);
    liveScoreService = new LiveScoreService(prismaService, gateway);
    scoringService = new ScoringService(prismaService, liveScoreService);
    matchesService = new MatchesService(prismaService, statsService);

    await matchesService.start(ids.matchId, {
      id: ids.scorer,
      email: "pg-scorer@test.local",
      role: UserRole.SCORER,
    });

    const inn = await prisma.innings.findFirstOrThrow({
      where: { matchId: ids.matchId, inningsNumber: 1 },
    });
    ids.inningsId = inn.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("serializes two concurrent writes at the same expectedVersion via advisory lock, handles idempotency, and rolls back failed transactions", async () => {
    const scorerActor = {
      id: ids.scorer,
      email: "pg-scorer@test.local",
      role: UserRole.SCORER,
    };

    // Race two concurrent writes with the SAME expectedVersion (0 -> 1 or whatever initial match.version is)
    const initialMatch = await prisma.match.findUniqueOrThrow({
      where: { id: ids.matchId },
    });
    const baseVersion = initialMatch.version;

    const cmd1 = "aaaa1111-1111-4111-8111-111111111111";
    const cmd2 = "aaaa1111-1111-4111-8111-111111111112";

    const [res1, res2] = await Promise.allSettled([
      scoringService.scoreBall(ids.matchId, scorerActor, {
        commandId: cmd1,
        expectedVersion: baseVersion,
        scorerEpoch: initialMatch.scorerEpoch,
        inningsId: ids.inningsId,
        strikerId: ids.p1,
        nonStrikerId: ids.p2,
        bowlerId: ids.b1,
        runsBatter: 4,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      }),
      scoringService.scoreBall(ids.matchId, scorerActor, {
        commandId: cmd2,
        expectedVersion: baseVersion,
        scorerEpoch: initialMatch.scorerEpoch,
        inningsId: ids.inningsId,
        strikerId: ids.p1,
        nonStrikerId: ids.p2,
        bowlerId: ids.b1,
        runsBatter: 2,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      }),
    ]);

    const fulfilled = [res1, res2].filter((r) => r.status === "fulfilled");
    const rejected = [res1, res2].filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );

    const winner = (
      fulfilled[0] as PromiseFulfilledResult<
        Awaited<ReturnType<ScoringService["scoreBall"]>>
      >
    ).value;
    const winnerCmd = winner.event.runsBatter === 4 ? cmd1 : cmd2;
    const winnerRuns = winner.event.runsBatter;

    const countAfterRace = await prisma.ballEvent.count({
      where: { matchId: ids.matchId },
    });
    expect(countAfterRace).toBe(1);

    // Retry identical command even at stale baseVersion -> returns saved outcome without duplicating
    const retry = await scoringService.scoreBall(ids.matchId, scorerActor, {
      commandId: winnerCmd,
      expectedVersion: baseVersion,
      scorerEpoch: initialMatch.scorerEpoch,
      inningsId: ids.inningsId,
      strikerId: ids.p1,
      nonStrikerId: ids.p2,
      bowlerId: ids.b1,
      runsBatter: winnerRuns,
      extrasType: null,
      extrasRuns: 0,
      wicket: null,
    });
    expect(retry.matchVersion).toBe(baseVersion + 1);
    expect(
      await prisma.ballEvent.count({ where: { matchId: ids.matchId } }),
    ).toBe(1);

    // Reuse commandId with modified payload -> ConflictException
    await expect(
      scoringService.scoreBall(ids.matchId, scorerActor, {
        commandId: winnerCmd,
        expectedVersion: baseVersion + 1,
        scorerEpoch: initialMatch.scorerEpoch,
        inningsId: ids.inningsId,
        strikerId: ids.p1,
        nonStrikerId: ids.p2,
        bowlerId: ids.b1,
        runsBatter: winnerRuns === 4 ? 6 : 4,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      }),
    ).rejects.toThrow(ConflictException);

    // Real Postgres transaction rollback check
    const eventsBeforeRollback = await prisma.ballEvent.count({
      where: { matchId: ids.matchId },
    });
    const auditsBeforeRollback = await prisma.auditLog.count({
      where: { matchId: ids.matchId },
    });
    const outboxBeforeRollback = await prisma.outboxMessage.count({
      where: { matchId: ids.matchId },
    });

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.ballEvent.create({
          data: {
            matchId: ids.matchId,
            inningsId: ids.inningsId,
            sequenceNumber: 999,
            deliveryOrder: 999,
            overNumber: 1,
            ballInOver: 2,
            legalBallNumber: 2,
            strikerId: ids.p1,
            nonStrikerId: ids.p2,
            bowlerId: ids.b1,
            runsBatter: 6,
            extrasRuns: 0,
            isLegalBall: true,
            rawInput: {},
            createdById: ids.scorer,
          },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: ids.scorer,
            action: "SHOULD_ROLLBACK",
            entityType: "BallEvent",
            entityId: "temp",
            matchId: ids.matchId,
          },
        });
        throw new Error("Simulated DB failure before commit");
      }),
    ).rejects.toThrow("Simulated DB failure before commit");

    expect(
      await prisma.ballEvent.count({ where: { matchId: ids.matchId } }),
    ).toBe(eventsBeforeRollback);
    expect(
      await prisma.auditLog.count({ where: { matchId: ids.matchId } }),
    ).toBe(auditsBeforeRollback);
    expect(
      await prisma.outboxMessage.count({ where: { matchId: ids.matchId } }),
    ).toBe(outboxBeforeRollback);
  });

  it("persists undo, REALIGN_STRIKE corrections, audit trails, and enforces RBAC + MatchAccessGuard against Postgres", async () => {
    const scorerActor = {
      id: ids.scorer,
      email: "pg-scorer@test.local",
      role: UserRole.SCORER,
    };

    const matchNow = await prisma.match.findUniqueOrThrow({
      where: { id: ids.matchId },
    });

    // Score a wide after existing 1 legal delivery
    const wideRes = await scoringService.scoreBall(ids.matchId, scorerActor, {
      commandId: "aaaa1111-1111-4111-8111-111111111113",
      expectedVersion: matchNow.version,
      scorerEpoch: matchNow.scorerEpoch,
      inningsId: ids.inningsId,
      strikerId: ids.p1,
      nonStrikerId: ids.p2,
      bowlerId: ids.b1,
      runsBatter: 0,
      extrasType: ExtrasType.WIDE,
      extrasRuns: 1,
      wicket: null,
    });
    expect(wideRes.matchState.legalBalls).toBe(1);

    // Undo the wide and verify original wide BallEvent remains in DB as isVoided=true
    const undoRes = await scoringService.undoLastBall(
      ids.matchId,
      scorerActor,
      {
        expectedVersion: wideRes.matchVersion,
        scorerEpoch: matchNow.scorerEpoch,
      },
    );
    expect(undoRes.matchState.legalBalls).toBe(1);

    const voidedWide = await prisma.ballEvent.findUniqueOrThrow({
      where: { id: wideRes.event.id },
    });
    expect(voidedWide.isVoided).toBe(true);
    expect(voidedWide.voidedByEventId).toBeTruthy();

    const firstBall = await prisma.ballEvent.findFirstOrThrow({
      where: { matchId: ids.matchId, isVoided: false },
    });
    await scoringService.correctBall(ids.matchId, scorerActor, {
      commandId: "aaaa1111-1111-4111-8111-111111111114",
      targetEventId: firstBall.id,
      expectedVersion: undoRes.matchVersion,
      scorerEpoch: matchNow.scorerEpoch,
      inningsId: ids.inningsId,
      strikerId: ids.p1,
      nonStrikerId: ids.p2,
      bowlerId: ids.b1,
      runsBatter: 1,
      extrasType: null,
      extrasRuns: 0,
      wicket: null,
      resolutionMode: "REALIGN_STRIKE",
      reason: "Postgres replay verification",
    });

    const corrections = await prisma.correctionEvent.findMany({
      where: { matchId: ids.matchId },
    });
    expect(corrections.some((c) => c.type === CorrectionType.VOID_BALL)).toBe(
      true,
    );
    expect(corrections.some((c) => c.type === CorrectionType.EDIT_BALL)).toBe(
      true,
    );

    const scorecard = await liveScoreService.getScorecard(ids.matchCode);
    expect(scorecard.total).toBe(1);

    // RBAC + MatchAccessGuard check against real PostgreSQL Match rows
    const matchGuard = new MatchAccessGuard(prisma as unknown as PrismaService);
    const rolesGuard = new RolesGuard(new Reflector());
    void rolesGuard;

    const ctxFor = (user: { id: string; email: string; role: UserRole }) =>
      ({
        switchToHttp: () => ({
          getRequest: () =>
            ({
              user,
              params: { matchId: ids.matchId },
            }) as unknown as AuthenticatedRequest,
        }),
      }) as unknown as ExecutionContext;

    await expect(
      matchGuard.canActivate(
        ctxFor({
          id: ids.admin,
          email: "pg-admin@test.local",
          role: UserRole.SUPER_ADMIN,
        }),
      ),
    ).resolves.toBe(true);
    await expect(
      matchGuard.canActivate(
        ctxFor({
          id: ids.organizer,
          email: "pg-org@test.local",
          role: UserRole.ORGANIZER,
        }),
      ),
    ).resolves.toBe(true);
    await expect(
      matchGuard.canActivate(
        ctxFor({
          id: ids.otherOrg,
          email: "pg-org2@test.local",
          role: UserRole.ORGANIZER,
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      matchGuard.canActivate(
        ctxFor({
          id: ids.scorer,
          email: "pg-scorer@test.local",
          role: UserRole.SCORER,
        }),
      ),
    ).resolves.toBe(true);
    await expect(
      matchGuard.canActivate(
        ctxFor({
          id: ids.otherScorer,
          email: "pg-scorer2@test.local",
          role: UserRole.SCORER,
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      matchGuard.canActivate(
        ctxFor({
          id: ids.captainUser,
          email: "pg-captain@test.local",
          role: UserRole.TEAM_CAPTAIN,
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      matchGuard.canActivate(
        ctxFor({
          id: ids.playerUser,
          email: "pg-player@test.local",
          role: UserRole.PLAYER,
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
