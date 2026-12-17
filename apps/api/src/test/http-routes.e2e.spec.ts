import "reflect-metadata";

import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import {
  CorrectionType,
  MatchStatus,
  MatchVisibility,
  UserRole,
} from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { ApiExceptionFilter } from "../common/filters/api-exception.filter";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { MatchAccessGuard } from "../common/guards/match-access.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { PrismaService } from "../database/prisma.service";
import { LiveScoreController } from "../modules/live-score/live-score.controller";
import { LiveScoreGateway } from "../modules/live-score/live-score.gateway";
import { LiveScoreService } from "../modules/live-score/live-score.service";
import { ScoringController } from "../modules/scoring/scoring.controller";
import { ScoringService } from "../modules/scoring/scoring.service";
import { CorrectBallDto } from "../modules/scoring/dto/correct-ball.dto";
import { ScoreBallDto } from "../modules/scoring/dto/score-ball.dto";
import { UndoBallDto } from "../modules/scoring/dto/undo-ball.dto";

type StoredBall = {
  id: string;
  matchId: string;
  inningsId: string;
  sequenceNumber: number;
  deliveryOrder: number | null;
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number | null;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsBatter: number;
  extrasType: "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE" | null;
  extrasRuns: number;
  associatedExtrasType: "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE" | null;
  associatedExtrasRuns: number;
  newBatterId: string | null;
  isLegalBall: boolean;
  wicketType: null;
  outPlayerId: null;
  fielderId: null;
  rawInput: Record<string, unknown>;
  isVoided: boolean;
  voidedByEventId: string | null;
  createdById: string;
  createdAt: Date;
};

function createInMemoryPrisma() {
  const match = {
    id: "match_1",
    matchCode: "TEST-CODE-1",
    status: MatchStatus.LIVE,
    visibility: MatchVisibility.PUBLIC,
    publishedRevision: 1,
    resultMessage: null as string | null,
    createdById: "org_1",
    scorerId: "scorer_1",
    teamAId: "team_a",
    teamBId: "team_b",
    teamA: { id: "team_a", name: "Focus", shortName: "FOC" },
    teamB: { id: "team_b", name: "Rivals", shortName: "RIV" },
    overs: 10,
    version: 1,
    scorerEpoch: 1,
    rulesProfile: {
      ballsPerOver: 6,
      maxOvers: 10,
      playersPerSide: 11,
      widePenalty: 1,
      noBallPenalty: 1,
      freeHitEnabled: true,
    },
    updatedAt: new Date("2026-07-08T00:00:00.000Z"),
  };

  const privateMatch = {
    ...match,
    id: "match_priv",
    matchCode: "PRIV-CODE-1",
    visibility: MatchVisibility.PRIVATE,
  };

  const innings = {
    id: "inn_1",
    matchId: "match_1",
    inningsNumber: 1,
    battingTeamId: "team_a",
    bowlingTeamId: "team_b",
    target: null as number | null,
    status: "LIVE",
    endedAt: null as Date | null,
  };

  let matchState: Record<string, unknown> = {
    matchId: "match_1",
    inningsId: "inn_1",
    battingTeamId: "team_a",
    bowlingTeamId: "team_b",
    score: 0,
    wickets: 0,
    legalBalls: 0,
    countedBalls: 0,
    oversText: "0.0",
    strikerId: "p1",
    nonStrikerId: "p2",
    bowlerId: "b1",
    target: null,
    requiredRuns: null,
    ballsRemaining: 60,
    freeHitPending: false,
    awaitingNewBatter: false,
    vacantEnd: null,
    status: MatchStatus.LIVE,
    snapshot: {
      score: 0,
      wickets: 0,
      legalBalls: 0,
      countedBalls: 0,
      oversText: "0.0",
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
      freeHitPending: false,
      awaitingNewBatter: false,
      vacantEnd: null,
      bowlerBalls: {},
      lastOver: [],
    },
    updatedAt: new Date("2026-07-08T00:00:00.000Z"),
  };

  const ballEvents: StoredBall[] = [];
  const commands = new Map<string, Record<string, unknown>>();
  const corrections: Array<Record<string, unknown>> = [];
  const audits: Array<Record<string, unknown>> = [];
  const outbox: Array<Record<string, unknown>> = [];

  const tx = {
    $queryRaw: vi.fn(() => Promise.resolve([])),
    scoringCommand: {
      findUnique: vi.fn(
        (args: {
          where: { matchId_commandId: { matchId: string; commandId: string } };
        }) => {
          const key = `${args.where.matchId_commandId.matchId}:${args.where.matchId_commandId.commandId}`;
          return Promise.resolve(commands.get(key) ?? null);
        },
      ),
      create: vi.fn((args: { data: Record<string, unknown> }) => {
        const key = `${String(args.data.matchId)}:${String(args.data.commandId)}`;
        commands.set(key, args.data);
        return Promise.resolve(args.data);
      }),
    },
    match: {
      findUnique: vi.fn(
        (args: { where: { id?: string; matchCode?: string } }) => {
          if (
            args.where.matchCode === "PRIV-CODE-1" ||
            args.where.id === "match_priv"
          ) {
            return Promise.resolve({
              ...privateMatch,
              matchState,
              innings: [innings],
            });
          }
          if (args.where.id === "boom_err") {
            return Promise.reject(
              new Error("ECONNREFUSED postgres://secret-db-host:5432"),
            );
          }
          if (args.where.id === "match_other") {
            return Promise.resolve({
              createdById: "other_org",
              scorerId: "other_scorer",
            });
          }
          if (
            args.where.id === "match_1" ||
            args.where.matchCode === "TEST-CODE-1"
          ) {
            return Promise.resolve({
              ...match,
              matchState,
              innings: [innings],
            });
          }
          return Promise.resolve(null);
        },
      ),
      update: vi.fn((args: { data: Record<string, unknown> }) => {
        Object.assign(match, args.data);
        return Promise.resolve(match);
      }),
    },
    innings: {
      findUnique: vi.fn(() => Promise.resolve(innings)),
      findFirst: vi.fn(() => Promise.resolve(innings)),
      update: vi.fn((args: { data: Record<string, unknown> }) => {
        Object.assign(innings, args.data);
        return Promise.resolve(innings);
      }),
    },
    matchPlayer: {
      findMany: vi.fn(() => Promise.resolve([])),
    },
    matchState: {
      findUnique: vi.fn(() => Promise.resolve(matchState)),
      upsert: vi.fn((args: { update: Record<string, unknown> }) => {
        matchState = { ...matchState, ...args.update };
        return Promise.resolve(matchState);
      }),
      update: vi.fn((args: { data: Record<string, unknown> }) => {
        matchState = { ...matchState, ...args.data };
        return Promise.resolve(matchState);
      }),
    },
    ballEvent: {
      aggregate: vi.fn(() =>
        Promise.resolve({
          _max: {
            sequenceNumber: ballEvents.reduce(
              (m, e) => Math.max(m, e.sequenceNumber),
              0,
            ),
          },
        }),
      ),
      create: vi.fn(
        (args: {
          data: Omit<
            StoredBall,
            "id" | "createdAt" | "isVoided" | "voidedByEventId"
          >;
        }) => {
          const created: StoredBall = {
            ...args.data,
            id: `ball_${ballEvents.length + 1}`,
            deliveryOrder: args.data.deliveryOrder ?? args.data.sequenceNumber,
            isVoided: false,
            voidedByEventId: null,
            createdAt: new Date("2026-07-08T00:00:00.000Z"),
          };
          ballEvents.push(created);
          return Promise.resolve(created);
        },
      ),
      findFirst: vi.fn(
        (args: { where: { id?: string; isVoided?: boolean } }) => {
          if (args.where.id) {
            return Promise.resolve(
              ballEvents.find((e) => e.id === args.where.id && !e.isVoided) ??
                null,
            );
          }
          return Promise.resolve(
            ballEvents.filter((e) => !e.isVoided).at(-1) ?? null,
          );
        },
      ),
      findMany: vi.fn((args?: { where?: { isVoided?: boolean } }) => {
        const list =
          args?.where?.isVoided === false
            ? ballEvents.filter((e) => !e.isVoided)
            : ballEvents;
        return Promise.resolve(list.map((e) => ({ ...e, innings })));
      }),
      update: vi.fn(
        (args: { where: { id: string }; data: Record<string, unknown> }) => {
          const target = ballEvents.find((e) => e.id === args.where.id);
          if (target) Object.assign(target, args.data);
          return Promise.resolve(target);
        },
      ),
    },
    correctionEvent: {
      findMany: vi.fn(() =>
        Promise.resolve(
          corrections.filter((c) => c.type === CorrectionType.SWAP_STRIKE),
        ),
      ),
      create: vi.fn((args: { data: Record<string, unknown> }) => {
        const created = { id: `corr_${corrections.length + 1}`, ...args.data };
        corrections.push(created);
        return Promise.resolve(created);
      }),
    },
    auditLog: {
      create: vi.fn((args: { data: Record<string, unknown> }) => {
        audits.push(args.data);
        return Promise.resolve(args.data);
      }),
    },
    outboxMessage: {
      create: vi.fn((args: { data: Record<string, unknown> }) => {
        const msg = {
          id: `out_${outbox.length + 1}`,
          publishedAt: null,
          ...args.data,
        };
        outbox.push(msg);
        return Promise.resolve(msg);
      }),
      findMany: vi.fn(() =>
        Promise.resolve(outbox.filter((m) => m.publishedAt === null)),
      ),
      update: vi.fn(
        (args: { where: { id: string }; data: Record<string, unknown> }) => {
          const msg = outbox.find((m) => m.id === args.where.id);
          if (msg) Object.assign(msg, args.data);
          return Promise.resolve(msg);
        },
      ),
    },
  };

  const prisma = {
    ...tx,
    $transaction: vi.fn((fn: (client: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  } as unknown as PrismaService;

  return { prisma, ballEvents, corrections, audits };
}

function stateOf(body: Record<string, unknown>): {
  score: number;
  legalBalls: number;
  strikerId: string;
} {
  return body.matchState as {
    score: number;
    legalBalls: number;
    strikerId: string;
  };
}

describe("HTTP routes end-to-end with guards, DTO validation, and error masking", () => {
  let app: INestApplication;
  const store = createInMemoryPrisma();

  beforeAll(async () => {
    const jwtService = {
      verifyAsync: vi.fn((token: string) => {
        if (token === "scorer-token") {
          return Promise.resolve({
            sub: "scorer_1",
            email: "scorer@example.com",
            role: UserRole.SCORER,
          });
        }
        if (token === "player-token") {
          return Promise.resolve({
            sub: "player_1",
            email: "player@example.com",
            role: UserRole.PLAYER,
          });
        }
        return Promise.reject(new Error("Invalid token"));
      }),
    } as unknown as JwtService;

    const reflector = new Reflector();
    const liveScoreGateway = {
      emitToMatch: vi.fn(),
    } as unknown as LiveScoreGateway;
    const configService = {
      getOrThrow: () => "test-secret",
    } as unknown as ConfigService;

    Reflect.defineMetadata(
      "design:paramtypes",
      [PrismaService],
      MatchAccessGuard,
    );
    Reflect.defineMetadata(
      "design:paramtypes",
      [ScoringService],
      ScoringController,
    );
    Reflect.defineMetadata(
      "design:paramtypes",
      [String, Object, ScoreBallDto],
      ScoringController.prototype,
      "scoreBall",
    );
    Reflect.defineMetadata(
      "design:paramtypes",
      [String, Object, UndoBallDto],
      ScoringController.prototype,
      "undoLastBall",
    );
    Reflect.defineMetadata(
      "design:paramtypes",
      [String, Object, CorrectBallDto],
      ScoringController.prototype,
      "correctBall",
    );
    Reflect.defineMetadata(
      "design:paramtypes",
      [LiveScoreService],
      LiveScoreController,
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [ScoringController, LiveScoreController],
      providers: [
        { provide: Reflector, useValue: reflector },
        { provide: PrismaService, useValue: store.prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
        { provide: LiveScoreGateway, useValue: liveScoreGateway },
        {
          provide: LiveScoreService,
          useFactory: () =>
            new LiveScoreService(store.prisma, liveScoreGateway),
        },
        {
          provide: ScoringService,
          useFactory: (liveSvc: LiveScoreService) =>
            new ScoringService(store.prisma, liveSvc),
          inject: [LiveScoreService],
        },
        {
          provide: MatchAccessGuard,
          useFactory: () => new MatchAccessGuard(store.prisma),
        },
        {
          provide: APP_GUARD,
          useFactory: () =>
            new JwtAuthGuard(reflector, jwtService, configService),
        },
        {
          provide: APP_GUARD,
          useFactory: () => new RolesGuard(reflector),
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalFilters(new ApiExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("enforces 401 missing auth, 403 wrong role, 403 wrong match, 400 invalid DTO, and redacts 500 DB details", async () => {
    const server = (app as { getHttpServer: () => unknown }).getHttpServer();

    await request(server)
      .post("/api/v1/matches/match_1/score-ball")
      .send({})
      .expect(401);

    await request(server)
      .post("/api/v1/matches/match_1/score-ball")
      .set("Authorization", "Bearer player-token")
      .send({
        commandId: "11111111-1111-4111-8111-111111111111",
        inningsId: "inn_1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 1,
        extrasRuns: 0,
      })
      .expect(403);

    await request(server)
      .post("/api/v1/matches/match_other/score-ball")
      .set("Authorization", "Bearer scorer-token")
      .send({
        commandId: "11111111-1111-4111-8111-111111111112",
        inningsId: "inn_1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 1,
        extrasRuns: 0,
      })
      .expect(403);

    // ValidationPipe rejects non-UUID + non-whitelisted properties even with valid cricket runs
    await request(server)
      .post("/api/v1/matches/match_1/score-ball")
      .set("Authorization", "Bearer scorer-token")
      .send({
        commandId: "not-a-uuid",
        inningsId: "inn_1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 1,
        extrasRuns: 0,
        sneakyField: true,
      })
      .expect(400);

    const serverErr = await request(server)
      .get("/api/v1/matches/boom_err/scorecard")
      .set("Authorization", "Bearer scorer-token")
      .expect(500);
    expect(serverErr.body.code).toBe("INTERNAL_SERVER_ERROR");
    expect(serverErr.body.message).toBe("Internal server error");
    expect(JSON.stringify(serverErr.body)).not.toContain("secret-db-host");
  });

  it("scores 4 + 1wd, replays idempotent retry, rejects commandId reuse, undoes wide, and allows REALIGN_STRIKE over HTTP", async () => {
    const server = (app as { getHttpServer: () => unknown }).getHttpServer();

    const fourRes = await request(server)
      .post("/api/v1/matches/match_1/score-ball")
      .set("Authorization", "Bearer scorer-token")
      .send({
        commandId: "22222222-2222-4222-8222-222222222221",
        expectedVersion: 1,
        scorerEpoch: 1,
        inningsId: "inn_1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 4,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      })
      .expect(201);
    expect(stateOf(fourRes.body).score).toBe(4);
    expect(stateOf(fourRes.body).legalBalls).toBe(1);
    expect(fourRes.body.matchVersion).toBe(2);

    // Idempotent retry even with old expectedVersion
    const retryRes = await request(server)
      .post("/api/v1/matches/match_1/score-ball")
      .set("Authorization", "Bearer scorer-token")
      .send({
        commandId: "22222222-2222-4222-8222-222222222221",
        expectedVersion: 1,
        scorerEpoch: 1,
        inningsId: "inn_1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 4,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      })
      .expect(201);
    expect(retryRes.body.matchVersion).toBe(2);
    expect(store.ballEvents).toHaveLength(1);

    // Reuse same commandId with different runs -> 409 conflict
    await request(server)
      .post("/api/v1/matches/match_1/score-ball")
      .set("Authorization", "Bearer scorer-token")
      .send({
        commandId: "22222222-2222-4222-8222-222222222221",
        expectedVersion: 2,
        scorerEpoch: 1,
        inningsId: "inn_1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 6,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      })
      .expect(409);

    // Score 1-run wide -> 5 runs, 1 legal ball
    const wideRes = await request(server)
      .post("/api/v1/matches/match_1/score-ball")
      .set("Authorization", "Bearer scorer-token")
      .send({
        commandId: "22222222-2222-4222-8222-222222222222",
        expectedVersion: 2,
        scorerEpoch: 1,
        inningsId: "inn_1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 0,
        extrasType: "WIDE",
        extrasRuns: 1,
        wicket: null,
      })
      .expect(201);
    expect(stateOf(wideRes.body).score).toBe(5);
    expect(stateOf(wideRes.body).legalBalls).toBe(1);
    expect(wideRes.body.matchVersion).toBe(3);

    // Undo wide via explicit UndoBallDto -> 4 runs, 1 legal ball, wide preserved as voided
    const undoRes = await request(server)
      .post("/api/v1/matches/match_1/undo-last-ball")
      .set("Authorization", "Bearer scorer-token")
      .send({ expectedVersion: 3, scorerEpoch: 1 })
      .expect(201);
    expect(stateOf(undoRes.body).score).toBe(4);
    expect(stateOf(undoRes.body).legalBalls).toBe(1);
    expect(store.ballEvents[1]?.isVoided).toBe(true);
    expect(
      store.corrections.some((c) => c.type === CorrectionType.VOID_BALL),
    ).toBe(true);
    expect(store.audits.length).toBeGreaterThanOrEqual(3);

    // Edit ball_1 using resolutionMode: REALIGN_STRIKE over HTTP (accepted by ValidationPipe)
    const editRes = await request(server)
      .post("/api/v1/matches/match_1/correct-ball")
      .set("Authorization", "Bearer scorer-token")
      .send({
        commandId: "22222222-2222-4222-8222-222222222223",
        targetEventId: "ball_1",
        expectedVersion: 4,
        scorerEpoch: 1,
        inningsId: "inn_1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 1,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
        resolutionMode: "REALIGN_STRIKE",
        reason: "Changed 4 to 1",
      })
      .expect(201);
    expect(stateOf(editRes.body).score).toBe(1);
    expect(stateOf(editRes.body).strikerId).toBe("p2");

    // Public snapshot works anonymously; private match blocks anonymous viewer
    const liveRes = await request(server)
      .get("/api/v1/live/TEST-CODE-1")
      .expect(200);
    expect(liveRes.body.score).toBe(1);

    await request(server).get("/api/v1/live/PRIV-CODE-1").expect(403);
  });
});
