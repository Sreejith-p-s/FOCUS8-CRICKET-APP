import { Injectable, NotFoundException } from "@nestjs/common";
import { MatchStatus, MatchVisibility, Prisma, UserRole } from "@prisma/client";
import {
  aggregateCareer,
  calculateCareerRates,
  calculatePlayerMatchStats,
  formatOvers,
  type CareerAggregate,
  type CareerDerivedRates,
  type PlayerMatchStats as CorePlayerMatchStats,
} from "cricengine";

import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { PrismaService } from "../../database/prisma.service";
import {
  dbEventToCore,
  resolveMatchRules,
  sortBallEvents,
} from "../scoring/event-mapper";

export type PermittedMatchSummary = {
  visibility: MatchVisibility;
  createdById: string;
  scorerId: string | null;
};

export function canViewPlayerMatch(
  match: PermittedMatchSummary,
  viewer?: AuthenticatedUser | null,
): boolean {
  if (match.visibility === MatchVisibility.PUBLIC) return true;
  if (!viewer) return false;
  if (viewer.role === UserRole.SUPER_ADMIN) return true;
  return match.createdById === viewer.id || match.scorerId === viewer.id;
}

export function sanitizePlayerProfile<
  T extends { phone?: string | null; claimedByUserId?: string | null },
>(
  player: T,
  viewer?: AuthenticatedUser | null,
): Omit<T, "phone" | "claimedByUserId"> & { isOwner: boolean } {
  const isOwner = Boolean(
    viewer &&
    (viewer.role === UserRole.SUPER_ADMIN ||
      (player.claimedByUserId && player.claimedByUserId === viewer.id)),
  );
  const { phone: _phone, claimedByUserId: _claimedBy, ...rest } = player;
  void _phone;
  void _claimedBy;
  return { ...rest, isOwner };
}

type PlayerMatchStatsPersistData = Omit<
  Prisma.PlayerMatchStatsUncheckedCreateInput,
  "matchId" | "playerId"
>;

export type PlayerHistoryEntry = {
  id: string;
  matchId: string;
  matchCode: string;
  datePlayed: string;
  teamId: string | null;
  teamName: string;
  opponentName: string;
  format: string;
  overs: number;
  venue: string | null;
  status: MatchStatus;
  verificationLabel: string;
  resultMessage: string | null;
  resultRevision: number;
  isLive: boolean;
  scorecardPath: string;
  batting: {
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    out: boolean;
    dismissalType: string | null;
    batted: boolean;
  };
  bowling: {
    balls: number;
    overs: string;
    runs: number;
    wickets: number;
    wides: number;
    noBalls: number;
  };
  fielding: {
    catches: number;
    runOuts: number;
    stumpings: number;
  };
};

function verificationLabelForStatus(status: MatchStatus): string {
  switch (status) {
    case MatchStatus.FINAL:
      return "Official Final";
    case MatchStatus.COMPLETED:
      return "Completed";
    case MatchStatus.PROVISIONAL:
      return "Provisional";
    case MatchStatus.LIVE:
      return "Live";
    case MatchStatus.PAUSED:
      return "Paused";
    case MatchStatus.ABANDONED:
      return "Abandoned";
    default:
      return status;
  }
}

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  async finalizeMatchStats(matchId: string, actorUserId: string | null = null) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: {
        id: true,
        status: true,
        rulesProfile: true,
        overs: true,
        publishedRevision: true,
      },
    });
    if (!match) throw new NotFoundException("Match not found");

    const [events, matchPlayers, existingStats] = await Promise.all([
      this.prisma.ballEvent.findMany({
        where: { matchId, isVoided: false },
        orderBy: [{ inningsId: "asc" }, { sequenceNumber: "asc" }],
      }),
      this.prisma.matchPlayer.findMany({
        where: { matchId },
        select: { playerId: true, teamId: true },
      }),
      this.prisma.playerMatchStats.findMany({
        where: { matchId },
        select: { playerId: true },
      }),
    ]);

    const teamByPlayer = new Map(
      matchPlayers.map((item) => [item.playerId, item.teamId]),
    );
    const orderedEvents = sortBallEvents(events).map(dbEventToCore);
    const stats = calculatePlayerMatchStats({
      events: orderedEvents,
      rules: resolveMatchRules(match),
    });
    const statsByPlayer = new Map(stats.map((s) => [s.playerId, s]));
    const affectedPlayerIds = new Set([
      ...matchPlayers.map((item) => item.playerId),
      ...stats.map((item) => item.playerId),
    ]);

    await this.prisma.$transaction(async (client) => {
      await client.playerMatchStats.updateMany({
        where: { matchId },
        data: { isStale: true },
      });

      for (const playerId of affectedPlayerIds) {
        const stat = statsByPlayer.get(playerId) ?? {
          playerId,
          batting: {
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
            strikeRate: 0,
            out: false,
            dismissalType: null,
          },
          bowling: {
            balls: 0,
            overs: "0.0",
            runsConceded: 0,
            wickets: 0,
            economy: 0,
            wides: 0,
            noBalls: 0,
          },
          fielding: { catches: 0, runOuts: 0, stumpings: 0 },
        };
        const data = {
          ...this.playerMatchStatsData(stat, teamByPlayer.get(playerId)),
          resultRevision: match.publishedRevision ?? 1,
        };
        await client.playerMatchStats.upsert({
          where: {
            matchId_playerId: {
              matchId,
              playerId,
            },
          },
          update: data,
          create: {
            ...data,
            matchId,
            playerId,
          },
        });
      }

      await client.auditLog.create({
        data: {
          actorUserId,
          action: "FINALIZE_PLAYER_STATS",
          entityType: "Match",
          entityId: matchId,
          matchId,
          after: {
            playerCount: affectedPlayerIds.size,
            eventCount: events.length,
            status: match.status,
          },
        },
      });
    });

    const rebuildIds = new Set<string>([
      ...affectedPlayerIds,
      ...(Array.isArray(existingStats)
        ? existingStats
            .map((row) => row.playerId)
            .filter((id): id is string => typeof id === "string")
        : []),
    ]);

    await Promise.all(
      [...rebuildIds].map((playerId) => this.rebuildCareerStats(playerId)),
    );

    return this.prisma.playerMatchStats.findMany({
      where: { matchId, isStale: false },
      include: { player: true },
      orderBy: { generatedAt: "desc" },
    });
  }

  async invalidateMatchStats(matchId: string): Promise<void> {
    const existingRows = await this.prisma.playerMatchStats.findMany({
      where: { matchId, isStale: false },
      select: { playerId: true },
    });
    if (!Array.isArray(existingRows) || existingRows.length === 0) return;

    await this.prisma.playerMatchStats.updateMany({
      where: { matchId },
      data: { isStale: true },
    });

    const affected = new Set(existingRows.map((r) => r.playerId));
    await Promise.all(
      [...affected].map((playerId) => this.rebuildCareerStats(playerId)),
    );
  }

  async rebuildCareerStats(playerId: string) {
    const player = await this.prisma.player.findUnique({
      where: { id: playerId },
      select: { id: true },
    });
    if (!player) throw new NotFoundException("Player not found");

    const matchStats = await this.prisma.playerMatchStats.findMany({
      where: {
        playerId,
        isStale: false,
        match: {
          status: { in: [MatchStatus.COMPLETED, MatchStatus.FINAL] },
        },
      },
      orderBy: { generatedAt: "asc" },
    });
    const aggregate = aggregateCareer(matchStats);

    return this.prisma.playerCareerStats.upsert({
      where: { playerId },
      update: aggregate,
      create: { playerId, ...aggregate },
    });
  }

  async leaderboard() {
    const publicPlayerSelect = {
      id: true,
      name: true,
      photoUrl: true,
      battingStyle: true,
      bowlingStyle: true,
    } as const;
    const [mostRuns, highestScore, mostWickets, mostSixes, bestEconomy] =
      await Promise.all([
        this.prisma.playerCareerStats.findMany({
          take: 10,
          orderBy: [{ runs: "desc" }, { matches: "asc" }],
          include: { player: { select: publicPlayerSelect } },
        }),
        this.prisma.playerCareerStats.findMany({
          take: 10,
          orderBy: [{ highestScore: "desc" }, { matches: "asc" }],
          include: { player: { select: publicPlayerSelect } },
        }),
        this.prisma.playerCareerStats.findMany({
          take: 10,
          orderBy: [{ bowlingWickets: "desc" }, { bowlingRuns: "asc" }],
          include: { player: { select: publicPlayerSelect } },
        }),
        this.prisma.playerCareerStats.findMany({
          take: 10,
          orderBy: [{ sixes: "desc" }, { runs: "desc" }],
          include: { player: { select: publicPlayerSelect } },
        }),
        this.prisma.playerCareerStats.findMany({
          where: { bowlingBalls: { gte: 24 } },
          include: { player: { select: publicPlayerSelect } },
        }),
      ]);

    return {
      mostRuns,
      highestScore,
      mostWickets,
      mostSixes,
      bestEconomy: bestEconomy
        .map((item) => ({
          ...item,
          economy:
            item.bowlingBalls > 0
              ? Number(((item.bowlingRuns / item.bowlingBalls) * 6).toFixed(2))
              : 0,
        }))
        .sort(
          (a, b) =>
            a.economy - b.economy || b.bowlingWickets - a.bowlingWickets,
        )
        .slice(0, 10),
    };
  }

  async playerStats(playerId: string, viewer?: AuthenticatedUser | null) {
    return this.getPlayerCareerAndHistory(playerId, viewer);
  }

  async getPlayerCareerAndHistory(
    playerId: string,
    viewer?: AuthenticatedUser | null,
    options?: { cursor?: string | undefined; limit?: number | undefined },
  ): Promise<{
    player: ReturnType<typeof sanitizePlayerProfile>;
    careerStats: CareerAggregate;
    rates: CareerDerivedRates;
    matchStats: PlayerHistoryEntry[];
    livePerformances: PlayerHistoryEntry[];
    nextCursor: string | null;
  }> {
    const player = await this.prisma.player.findUnique({
      where: { id: playerId },
      select: {
        id: true,
        name: true,
        photoUrl: true,
        battingStyle: true,
        bowlingStyle: true,
        isClaimed: true,
        claimedByUserId: true,
        teams: {
          include: {
            team: { select: { id: true, name: true, shortName: true } },
          },
          orderBy: { createdAt: "desc" },
        },
        careerStats: true,
      },
    });
    if (!player) throw new NotFoundException("Player not found");

    const [rawCompletedRows, rawLiveRows] = await Promise.all([
      this.prisma.playerMatchStats.findMany({
        where: {
          playerId,
          isStale: false,
          match: {
            status: { in: [MatchStatus.COMPLETED, MatchStatus.FINAL] },
          },
        },
        include: {
          match: {
            include: {
              teamA: { select: { id: true, name: true, shortName: true } },
              teamB: { select: { id: true, name: true, shortName: true } },
            },
          },
        },
      }),
      this.prisma.matchPlayer?.findMany
        ? this.prisma.matchPlayer.findMany({
            where: {
              playerId,
              match: {
                status: {
                  in: [
                    MatchStatus.LIVE,
                    MatchStatus.PAUSED,
                    MatchStatus.INNINGS_BREAK,
                    MatchStatus.PROVISIONAL,
                  ],
                },
              },
            },
            include: {
              team: { select: { id: true, name: true, shortName: true } },
              match: {
                include: {
                  teamA: { select: { id: true, name: true, shortName: true } },
                  teamB: { select: { id: true, name: true, shortName: true } },
                  ballEvents: {
                    where: { isVoided: false },
                    orderBy: [{ inningsId: "asc" }, { sequenceNumber: "asc" }],
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const permittedCompleted = rawCompletedRows
      .filter((row) => canViewPlayerMatch(row.match, viewer))
      .sort(
        (a, b) =>
          b.match.createdAt.getTime() - a.match.createdAt.getTime() ||
          b.matchId.localeCompare(a.matchId),
      );

    const careerStats = aggregateCareer(permittedCompleted);
    const rates = calculateCareerRates(careerStats);

    const completedEntries: PlayerHistoryEntry[] = permittedCompleted.map(
      (row) => {
        const rules = resolveMatchRules(row.match);
        const isTeamA = row.teamId === row.match.teamAId;
        const teamName = row.teamId
          ? isTeamA
            ? row.match.teamA.name
            : row.match.teamB.name
          : "Unknown";
        const opponentName = row.teamId
          ? isTeamA
            ? row.match.teamB.name
            : row.match.teamA.name
          : `${row.match.teamA.name} / ${row.match.teamB.name}`;
        const batted =
          row.battingBalls > 0 ||
          row.battingRuns > 0 ||
          row.battingOut ||
          row.dismissalType === "RETIRED_HURT";

        return {
          id: row.id,
          matchId: row.matchId,
          matchCode: row.match.matchCode,
          datePlayed: row.match.createdAt.toISOString(),
          teamId: row.teamId,
          teamName,
          opponentName,
          format: row.match.matchType,
          overs: row.match.overs,
          venue: row.match.venue,
          status: row.match.status,
          verificationLabel: verificationLabelForStatus(row.match.status),
          resultMessage: row.match.resultMessage,
          resultRevision: row.resultRevision,
          isLive: false,
          scorecardPath: `/live/${row.match.matchCode}`,
          batting: {
            runs: row.battingRuns,
            balls: row.battingBalls,
            fours: row.fours,
            sixes: row.sixes,
            out: row.battingOut,
            dismissalType: row.dismissalType,
            batted,
          },
          bowling: {
            balls: row.bowlingBalls,
            overs: formatOvers(row.bowlingBalls, rules),
            runs: row.bowlingRuns,
            wickets: row.bowlingWickets,
            wides: row.wides,
            noBalls: row.noBalls,
          },
          fielding: {
            catches: row.catches,
            runOuts: row.runOuts,
            stumpings: row.stumpings,
          },
        };
      },
    );

    const liveEntries: PlayerHistoryEntry[] = rawLiveRows
      .filter((row) => canViewPlayerMatch(row.match, viewer))
      .sort(
        (a, b) =>
          b.match.createdAt.getTime() - a.match.createdAt.getTime() ||
          b.matchId.localeCompare(a.matchId),
      )
      .map((row) => {
        const rules = resolveMatchRules(row.match);
        const ordered = sortBallEvents(row.match.ballEvents).map(dbEventToCore);
        const playerStat = calculatePlayerMatchStats({
          events: ordered,
          rules,
        }).find((s) => s.playerId === playerId);
        const opponent =
          row.teamId === row.match.teamAId
            ? row.match.teamB.name
            : row.match.teamA.name;
        const battingRuns = playerStat?.batting.runs ?? 0;
        const battingBalls = playerStat?.batting.balls ?? 0;
        const battingOut = playerStat?.batting.out ?? false;
        const dismissalType = playerStat?.batting.dismissalType ?? null;
        const batted =
          battingBalls > 0 ||
          battingRuns > 0 ||
          battingOut ||
          dismissalType === "RETIRED_HURT";

        return {
          id: row.id,
          matchId: row.matchId,
          matchCode: row.match.matchCode,
          datePlayed: row.match.createdAt.toISOString(),
          teamId: row.teamId,
          teamName: row.team.name,
          opponentName: opponent,
          format: row.match.matchType,
          overs: row.match.overs,
          venue: row.match.venue,
          status: row.match.status,
          verificationLabel: verificationLabelForStatus(row.match.status),
          resultMessage: row.match.resultMessage,
          resultRevision: row.match.publishedRevision,
          isLive: true,
          scorecardPath: `/live/${row.match.matchCode}`,
          batting: {
            runs: battingRuns,
            balls: battingBalls,
            fours: playerStat?.batting.fours ?? 0,
            sixes: playerStat?.batting.sixes ?? 0,
            out: battingOut,
            dismissalType,
            batted,
          },
          bowling: {
            balls: playerStat?.bowling.balls ?? 0,
            overs:
              playerStat?.bowling.overs ??
              formatOvers(playerStat?.bowling.balls ?? 0, rules),
            runs: playerStat?.bowling.runsConceded ?? 0,
            wickets: playerStat?.bowling.wickets ?? 0,
            wides: playerStat?.bowling.wides ?? 0,
            noBalls: playerStat?.bowling.noBalls ?? 0,
          },
          fielding: {
            catches: playerStat?.fielding.catches ?? 0,
            runOuts: playerStat?.fielding.runOuts ?? 0,
            stumpings: playerStat?.fielding.stumpings ?? 0,
          },
        };
      });

    const limit = Math.min(50, Math.max(1, options?.limit ?? 20));
    const startIndex = options?.cursor
      ? Math.max(
          0,
          completedEntries.findIndex(
            (item) => item.matchId === options.cursor,
          ) + 1,
        )
      : 0;
    const pagedHistory = completedEntries.slice(startIndex, startIndex + limit);
    const nextCursor =
      startIndex + limit < completedEntries.length
        ? (pagedHistory[pagedHistory.length - 1]?.matchId ?? null)
        : null;

    return {
      player: sanitizePlayerProfile(player, viewer),
      careerStats,
      rates,
      matchStats: pagedHistory,
      livePerformances: liveEntries,
      nextCursor,
    };
  }

  async teamStats(teamId: string) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        players: {
          include: {
            player: {
              include: { careerStats: true },
            },
          },
          orderBy: { player: { name: "asc" } },
        },
      },
    });
    if (!team) throw new NotFoundException("Team not found");

    const players = team.players.map((item) => item.player);
    return {
      team,
      totals: players.reduce(
        (totals, player) => {
          const stats = player.careerStats;
          if (!stats) return totals;
          totals.matches += stats.matches;
          totals.runs += stats.runs;
          totals.wickets += stats.bowlingWickets;
          totals.catches += stats.catches;
          totals.sixes += stats.sixes;
          return totals;
        },
        { matches: 0, runs: 0, wickets: 0, catches: 0, sixes: 0 },
      ),
      players,
    };
  }

  private playerMatchStatsData(
    stat: CorePlayerMatchStats,
    teamId: string | undefined,
  ): PlayerMatchStatsPersistData {
    return {
      catches: stat.fielding.catches,
      runOuts: stat.fielding.runOuts,
      stumpings: stat.fielding.stumpings,
      generatedAt: new Date(),
      isStale: false,
      ...(teamId ? { teamId } : {}),
      battingRuns: stat.batting.runs,
      battingBalls: stat.batting.balls,
      fours: stat.batting.fours,
      sixes: stat.batting.sixes,
      battingOut: stat.batting.out,
      dismissalType: stat.batting.dismissalType,
      bowlingBalls: stat.bowling.balls,
      bowlingRuns: stat.bowling.runsConceded,
      bowlingWickets: stat.bowling.wickets,
      wides: stat.bowling.wides,
      noBalls: stat.bowling.noBalls,
    };
  }
}
