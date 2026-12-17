import { MatchStatus, MatchVisibility, UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { PlayersService } from "../players/players.service";
import { StatsService } from "./stats.service";

describe("Player Legacy Phase 1: Amit lifecycle, retries, corrections & privacy", () => {
  it("tracks completed vs live matches separately, survives retries/corrections without duplication, and enforces visibility", async () => {
    const amitId = "player_amit";
    const ownerUser = {
      id: "user_organizer",
      email: "org@local",
      role: UserRole.ORGANIZER,
    };
    const otherUser = {
      id: "user_other",
      email: "other@local",
      role: UserRole.PLAYER,
    };

    const match1 = {
      id: "m1",
      matchCode: "FXI-OPP-01",
      status: MatchStatus.COMPLETED as MatchStatus,
      visibility: MatchVisibility.PUBLIC as MatchVisibility,
      createdById: ownerUser.id,
      scorerId: ownerUser.id,
      overs: 7,
      matchType: "FRIENDLY",
      venue: "Community Ground",
      resultMessage: "Focus XI won by 10 runs" as string | null,
      publishedRevision: 1,
      rulesProfile: { ballsPerOver: 6, maxOvers: 7, playersPerSide: 8 },
      createdAt: new Date("2026-07-01T10:00:00.000Z"),
      teamAId: "team_focus",
      teamBId: "team_opp1",
      teamA: { id: "team_focus", name: "Focus XI", shortName: "FXI" },
      teamB: { id: "team_opp1", name: "Rivals XI", shortName: "RXI" },
    };

    let match2Status: MatchStatus = MatchStatus.LIVE;
    const match2 = {
      id: "m2",
      matchCode: "UXI-OPP-02",
      status: match2Status as MatchStatus,
      visibility: MatchVisibility.PUBLIC as MatchVisibility,
      createdById: ownerUser.id,
      scorerId: ownerUser.id,
      overs: 7,
      matchType: "FRIENDLY",
      venue: "United Oval",
      resultMessage: null as string | null,
      publishedRevision: 1,
      rulesProfile: { ballsPerOver: 6, maxOvers: 7, playersPerSide: 8 },
      createdAt: new Date("2026-07-02T10:00:00.000Z"),
      teamAId: "team_united",
      teamBId: "team_opp2",
      teamA: { id: "team_united", name: "United XI", shortName: "UXI" },
      teamB: { id: "team_opp2", name: "Titans XI", shortName: "TXI" },
    };

    const privateMatch = {
      id: "m3_priv",
      matchCode: "PRV-03",
      status: MatchStatus.FINAL as MatchStatus,
      visibility: MatchVisibility.PRIVATE as MatchVisibility,
      createdById: ownerUser.id,
      scorerId: ownerUser.id,
      overs: 7,
      matchType: "FRIENDLY",
      venue: "Secret Pitch",
      resultMessage: "Secret XI won by 5 runs" as string | null,
      publishedRevision: 1,
      rulesProfile: { ballsPerOver: 6, maxOvers: 7, playersPerSide: 8 },
      createdAt: new Date("2026-07-03T10:00:00.000Z"),
      teamAId: "team_focus",
      teamBId: "team_opp1",
      teamA: { id: "team_focus", name: "Focus XI", shortName: "FXI" },
      teamB: { id: "team_opp1", name: "Rivals XI", shortName: "RXI" },
    };

    const m2LiveEvents = [
      // 22* from 15 balls: 15 legal deliveries totaling 22 runs
      ...Array.from({ length: 14 }, (_, idx) => ({
        id: `m2_ev_${idx + 1}`,
        matchId: "m2",
        inningsId: "inn_m2_1",
        sequenceNumber: idx + 1,
        deliveryOrder: idx + 1,
        strikerId: amitId,
        nonStrikerId: "partner_2",
        bowlerId: "bowler_2",
        runsBatter: idx === 0 ? 4 : idx === 1 ? 4 : 0,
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
        createdById: ownerUser.id,
        createdAt: new Date("2026-07-02T10:05:00.000Z"),
      })),
      {
        id: "m2_ev_15",
        matchId: "m2",
        inningsId: "inn_m2_1",
        sequenceNumber: 15,
        deliveryOrder: 15,
        strikerId: amitId,
        nonStrikerId: "partner_2",
        bowlerId: "bowler_2",
        runsBatter: 14 - 0, // Wait: let's keep legal single-ball batter values <= 6!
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
        createdById: ownerUser.id,
        createdAt: new Date("2026-07-02T10:06:00.000Z"),
      },
    ];
    // Adjust m2_ev_3..m2_ev_5 cleanly to valid cricket runs (4+4+4+4+6 = 22)
    m2LiveEvents[2]!.runsBatter = 4;
    m2LiveEvents[3]!.runsBatter = 4;
    m2LiveEvents[14]!.runsBatter = 6;

    const storedMatchStats = new Map<
      string,
      {
        id: string;
        matchId: string;
        playerId: string;
        teamId: string | null;
        battingRuns: number;
        battingBalls: number;
        fours: number;
        sixes: number;
        battingOut: boolean;
        dismissalType: null;
        bowlingBalls: number;
        bowlingRuns: number;
        bowlingWickets: number;
        wides: number;
        noBalls: number;
        catches: number;
        runOuts: number;
        stumpings: number;
        resultRevision: number;
        generatedAt: Date;
        isStale: boolean;
      }
    >();

    // Completed match 1: 36 off 24 out
    storedMatchStats.set("m1:player_amit", {
      id: "pms_m1",
      matchId: "m1",
      playerId: amitId,
      teamId: "team_focus",
      battingRuns: 36,
      battingBalls: 24,
      fours: 4,
      sixes: 1,
      battingOut: true,
      dismissalType: null,
      bowlingBalls: 0,
      bowlingRuns: 0,
      bowlingWickets: 0,
      wides: 0,
      noBalls: 0,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
      resultRevision: 1,
      generatedAt: new Date("2026-07-01T11:00:00.000Z"),
      isStale: false,
    });
    // Completed PRIVATE match 3 (must not leak to unrelated viewer!)
    storedMatchStats.set("m3_priv:player_amit", {
      id: "pms_m3",
      matchId: "m3_priv",
      playerId: amitId,
      teamId: "team_focus",
      battingRuns: 100,
      battingBalls: 40,
      fours: 10,
      sixes: 5,
      battingOut: false,
      dismissalType: null,
      bowlingBalls: 0,
      bowlingRuns: 0,
      bowlingWickets: 0,
      wides: 0,
      noBalls: 0,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
      resultRevision: 1,
      generatedAt: new Date("2026-07-03T11:00:00.000Z"),
      isStale: false,
    });

    const careerStore = new Map<string, Record<string, unknown>>();
    const matchesById = new Map([
      ["m1", match1],
      ["m2", match2],
      ["m3_priv", privateMatch],
    ]);

    const tx = {
      playerMatchStats: {
        updateMany: vi.fn(
          ({
            where,
            data,
          }: {
            where: { matchId: string };
            data: { isStale: boolean };
          }) => {
            for (const row of storedMatchStats.values()) {
              if (row.matchId === where.matchId) row.isStale = data.isStale;
            }
            return Promise.resolve({ count: 1 });
          },
        ),
        upsert: vi.fn(
          ({
            where,
            update,
            create,
          }: {
            where: { matchId_playerId: { matchId: string; playerId: string } };
            update: Record<string, unknown>;
            create: Record<string, unknown>;
          }) => {
            const key = `${where.matchId_playerId.matchId}:${where.matchId_playerId.playerId}`;
            const prev = storedMatchStats.get(key);
            const next = {
              ...(prev ?? create),
              ...update,
              id: prev?.id ?? `pms_${key}`,
              matchId: where.matchId_playerId.matchId,
              playerId: where.matchId_playerId.playerId,
            } as NonNullable<typeof prev>;
            storedMatchStats.set(key, next);
            return Promise.resolve(next);
          },
        ),
      },
      auditLog: { create: vi.fn(() => Promise.resolve({})) },
    };

    const prisma = {
      player: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: amitId,
            name: "Amit",
            phone: "+919000000001",
            photoUrl: null,
            battingStyle: "Right-hand bat",
            bowlingStyle: null,
            isClaimed: false,
            claimedByUserId: null,
            teams: [
              {
                team: {
                  id: "team_united",
                  name: "United XI",
                  shortName: "UXI",
                },
              },
              {
                team: { id: "team_focus", name: "Focus XI", shortName: "FXI" },
              },
            ],
            careerStats: careerStore.get(amitId) ?? null,
          }),
        ),
      },
      match: {
        findUnique: vi.fn(({ where }: { where: { id: string } }) => {
          const m = matchesById.get(where.id);
          return Promise.resolve(
            m
              ? { ...m, status: where.id === "m2" ? match2Status : m.status }
              : null,
          );
        }),
      },
      ballEvent: {
        findMany: vi.fn(({ where }: { where: { matchId: string } }) =>
          Promise.resolve(where.matchId === "m2" ? m2LiveEvents : []),
        ),
      },
      matchPlayer: {
        findMany: vi.fn(
          ({ where }: { where: { matchId?: string; playerId?: string } }) => {
            if (where.matchId === "m2") {
              return Promise.resolve([
                { playerId: amitId, teamId: "team_united" },
              ]);
            }
            if (
              where.playerId === amitId &&
              match2Status === MatchStatus.LIVE
            ) {
              return Promise.resolve([
                {
                  id: "mp_m2",
                  matchId: "m2",
                  teamId: "team_united",
                  playerId: amitId,
                  team: {
                    id: "team_united",
                    name: "United XI",
                    shortName: "UXI",
                  },
                  match: {
                    ...match2,
                    status: match2Status,
                    ballEvents: m2LiveEvents,
                  },
                },
              ]);
            }
            return Promise.resolve([]);
          },
        ),
      },
      playerMatchStats: {
        findMany: vi.fn(
          ({
            where,
          }: {
            where: {
              playerId?: string;
              matchId?: string;
              isStale?: boolean;
              match?: { status?: { in?: MatchStatus[] } };
            };
          }) => {
            const rows = [...storedMatchStats.values()]
              .filter((row) => {
                if (where.playerId && row.playerId !== where.playerId)
                  return false;
                if (where.matchId && row.matchId !== where.matchId)
                  return false;
                if (
                  where.isStale !== undefined &&
                  row.isStale !== where.isStale
                )
                  return false;
                const m = matchesById.get(row.matchId);
                if (!m) return false;
                const effectiveStatus =
                  row.matchId === "m2" ? match2Status : m.status;
                if (
                  where.match?.status?.in &&
                  !where.match.status.in.includes(effectiveStatus)
                ) {
                  return false;
                }
                return true;
              })
              .map((row) => {
                const m = matchesById.get(row.matchId)!;
                const effectiveStatus =
                  row.matchId === "m2" ? match2Status : m.status;
                return { ...row, match: { ...m, status: effectiveStatus } };
              });
            return Promise.resolve(rows);
          },
        ),
      },
      playerCareerStats: {
        upsert: vi.fn(
          ({
            where,
            update,
          }: {
            where: { playerId: string };
            update: Record<string, unknown>;
          }) => {
            careerStore.set(where.playerId, update);
            return Promise.resolve(update);
          },
        ),
      },
      $transaction: vi.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const statsService = new StatsService(prisma);
    const playersService = new PlayersService(prisma, statsService);

    // 1. While match 2 is LIVE -> unrelated viewer sees only Focus XI (36 runs) in career and 22* in livePerformances, NEVER private match m3_priv!
    const whileLive = (await playersService.stats(
      amitId,
      otherUser,
    )) as Awaited<ReturnType<StatsService["getPlayerCareerAndHistory"]>>;
    expect("phone" in whileLive.player).toBe(false);
    expect("claimedByUserId" in whileLive.player).toBe(false);
    expect(whileLive.careerStats.matches).toBe(1);
    expect(whileLive.careerStats.runs).toBe(36);
    expect(whileLive.matchStats).toHaveLength(1);
    expect(whileLive.matchStats[0]?.scorecardPath).toBe("/live/FXI-OPP-01");
    expect(whileLive.livePerformances).toHaveLength(1);
    expect(whileLive.livePerformances[0]?.batting.runs).toBe(22);
    expect(whileLive.livePerformances[0]?.batting.out).toBe(false);

    // 2. Match 2 completes -> 2 matches, 58 runs, 39 balls, 1 not out, avg 58.00, SR 148.72
    match2Status = MatchStatus.COMPLETED;
    match2.status = MatchStatus.COMPLETED;
    await statsService.finalizeMatchStats("m2", ownerUser.id);
    const afterM2 = (await playersService.stats(amitId, otherUser)) as Awaited<
      ReturnType<StatsService["getPlayerCareerAndHistory"]>
    >;
    expect(afterM2.careerStats).toMatchObject({
      matches: 2,
      runs: 58,
      balls: 39,
      notOuts: 1,
    });
    expect(afterM2.rates).toMatchObject({
      battingAverage: 58,
      battingStrikeRate: 148.72,
    });
    expect(afterM2.livePerformances).toHaveLength(0);

    // 3. Retry completion / promote FINAL -> same 2 entries and totals
    match2Status = MatchStatus.FINAL;
    match2.status = MatchStatus.FINAL;
    match2.publishedRevision = 2;
    await statsService.finalizeMatchStats("m2", ownerUser.id);
    const afterRetry = (await playersService.stats(
      amitId,
      otherUser,
    )) as Awaited<ReturnType<StatsService["getPlayerCareerAndHistory"]>>;
    expect(afterRetry.matchStats).toHaveLength(2);
    expect(afterRetry.careerStats.runs).toBe(58);

    // 4. Approved correction changes 22* -> 20* -> 56 runs, avg 56.00, SR 143.59
    m2LiveEvents[14]!.runsBatter = 4;
    match2.publishedRevision = 3;
    await statsService.finalizeMatchStats("m2", ownerUser.id);
    const afterCorrection = (await playersService.stats(
      amitId,
      otherUser,
    )) as Awaited<ReturnType<StatsService["getPlayerCareerAndHistory"]>>;
    expect(afterCorrection.matchStats).toHaveLength(2);
    expect(afterCorrection.careerStats).toMatchObject({
      matches: 2,
      runs: 56,
      balls: 39,
      notOuts: 1,
    });
    expect(afterCorrection.rates).toMatchObject({
      battingAverage: 56,
      battingStrikeRate: 143.59,
    });

    // 5. Cursor pagination check for /players/:id/matches
    const page1 = (await playersService.matches(amitId, otherUser, {
      limit: 1,
    })) as {
      items: Array<{ matchId: string }>;
      nextCursor: string | null;
    };
    expect(page1.items).toHaveLength(1);
    expect(page1.items[0]?.matchId).toBe("m2");
    expect(page1.nextCursor).toBe("m2");

    const page2 = (await playersService.matches(amitId, otherUser, {
      cursor: "m2",
      limit: 1,
    })) as {
      items: Array<{ matchId: string }>;
      nextCursor: string | null;
    };
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0]?.matchId).toBe("m1");
    expect(page2.nextCursor).toBeNull();
  });
});
