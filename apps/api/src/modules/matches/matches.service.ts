import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MatchStatus, Prisma, TossDecision, UserRole } from "@prisma/client";

import { PrismaService } from "../../database/prisma.service";
import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { AssignScorerDto } from "./dto/assign-scorer.dto";
import { CreateMatchDto } from "./dto/create-match.dto";
import { PlayingXiDto } from "./dto/playing-xi.dto";
import { TossDto } from "./dto/toss.dto";
import { UpdateMatchDto } from "./dto/update-match.dto";
import { generateMatchCode } from "./match-code.util";
import { StatsService } from "../stats/stats.service";
import {
  createChaseState,
  determineFirstBattingTeam,
  maxLegalBalls,
  standardRules,
  type MatchState,
} from "cricengine";
import { lockMatch } from "../../database/match-lock";
import {
  computeMatchResultMessage as computeSharedMatchResultMessage,
  resolveMatchRules,
  stateSnapshotJson,
} from "../scoring/event-mapper";

const defaultRuleProfile = {
  ballsPerOver: 6,
  playersPerSide: 11,
  lastManBatting: false,
  allowRetiredOut: true,
  wideCountsAsLegalBall: false,
  noBallCountsAsLegalBall: false,
  superOverEnabled: false,
  freeHitEnabled: true,
  allowConsecutiveOvers: false,
};

const matchInclude = {
  teamA: true,
  teamB: true,
  scorer: {
    select: { id: true, name: true, email: true, role: true },
  },
  players: {
    include: {
      player: {
        select: {
          id: true,
          name: true,
          photoUrl: true,
          battingStyle: true,
          bowlingStyle: true,
          isClaimed: true,
        },
      },
      team: true,
    },
    orderBy: { player: { name: "asc" } },
  },
  innings: {
    orderBy: { inningsNumber: "asc" },
  },
  matchState: true,
} satisfies Prisma.MatchInclude;

@Injectable()
export class MatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly statsService: StatsService,
  ) {}

  async create(user: AuthenticatedUser, dto: CreateMatchDto) {
    if (dto.teamAId === dto.teamBId) {
      throw new BadRequestException("Teams must be different");
    }

    const [teamA, teamB] = await Promise.all([
      this.prisma.team.findUnique({ where: { id: dto.teamAId } }),
      this.prisma.team.findUnique({ where: { id: dto.teamBId } }),
    ]);

    if (!teamA || !teamB) {
      throw new NotFoundException("One or both teams were not found");
    }

    if (user.role !== UserRole.SUPER_ADMIN) {
      const ownsTeams =
        teamA.createdById === user.id && teamB.createdById === user.id;
      if (!ownsTeams)
        throw new ForbiddenException("No access to one or both teams");
    }

    const matchCode = await this.uniqueMatchCode(
      teamA.shortName ?? teamA.name,
      teamB.shortName ?? teamB.name,
    );

    return this.prisma.match.create({
      data: {
        matchCode,
        teamAId: dto.teamAId,
        teamBId: dto.teamBId,
        overs: dto.overs,
        matchType: dto.matchType.trim(),
        visibility: dto.visibility ?? "PUBLIC",
        ...(dto.leagueId ? { leagueId: dto.leagueId.trim() } : {}),
        rulesProfile: {
          ...defaultRuleProfile,
          maxOvers: dto.overs,
          ...dto.rulesProfile,
        },
        createdById: user.id,
        ...(dto.venue ? { venue: dto.venue.trim() } : {}),
      },
      include: matchInclude,
    });
  }

  async list(user: AuthenticatedUser) {
    const where: Prisma.MatchWhereInput =
      user.role === UserRole.SUPER_ADMIN
        ? {}
        : user.role === UserRole.SCORER
          ? { scorerId: user.id }
          : { createdById: user.id };

    return this.prisma.match.findMany({
      where,
      include: matchInclude,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async get(matchId: string, user: AuthenticatedUser) {
    const match = await this.findMatch(matchId);
    this.assertCanView(user, match);
    return match;
  }

  async update(matchId: string, dto: UpdateMatchDto) {
    const match = await this.findMatch(matchId);
    this.assertNotLive(match.status);

    const nextTeamA = dto.teamAId ?? match.teamAId;
    const nextTeamB = dto.teamBId ?? match.teamBId;
    if (nextTeamA === nextTeamB) {
      throw new BadRequestException("Teams must be different");
    }

    return this.prisma.match.update({
      where: { id: matchId },
      data: this.matchUpdateData(dto, match.rulesProfile),
      include: matchInclude,
    });
  }

  async listScorers() {
    return this.prisma.user.findMany({
      where: {
        role: {
          in: [UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER],
        },
      },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
      take: 100,
    });
  }

  async setPlayingXi(matchId: string, dto: PlayingXiDto) {
    const match = await this.findMatch(matchId);
    this.assertNotLive(match.status);

    const teamIds = new Set([match.teamAId, match.teamBId]);
    const playerIds = dto.players.map((item) => item.playerId);
    const uniquePlayers = new Set(playerIds);

    if (uniquePlayers.size !== playerIds.length) {
      throw new BadRequestException(
        "Playing XI cannot contain duplicate players",
      );
    }

    for (const item of dto.players) {
      if (!teamIds.has(item.teamId)) {
        throw new BadRequestException("Playing XI player has invalid teamId");
      }
    }

    const teamCounts = new Map<string, number>();
    for (const item of dto.players) {
      teamCounts.set(item.teamId, (teamCounts.get(item.teamId) ?? 0) + 1);
    }
    if (!teamCounts.get(match.teamAId) || !teamCounts.get(match.teamBId)) {
      throw new BadRequestException("Playing XI must include both teams");
    }

    const memberships = await this.prisma.teamPlayer.findMany({
      where: {
        OR: dto.players.map((item) => ({
          teamId: item.teamId,
          playerId: item.playerId,
        })),
      },
      select: {
        teamId: true,
        playerId: true,
        player: { select: { name: true } },
      },
    });
    const membershipMap = new Map(
      memberships.map((item) => [
        `${item.teamId}:${item.playerId}`,
        item.player.name,
      ]),
    );
    for (const item of dto.players) {
      if (!membershipMap.has(`${item.teamId}:${item.playerId}`)) {
        throw new BadRequestException(
          "Every playing XI player must belong to their team",
        );
      }
    }

    await this.prisma.$transaction([
      this.prisma.matchPlayer.deleteMany({ where: { matchId } }),
      ...dto.players.map((item) =>
        this.prisma.matchPlayer.create({
          data: {
            matchId,
            teamId: item.teamId,
            playerId: item.playerId,
            displayName:
              membershipMap.get(`${item.teamId}:${item.playerId}`) ?? null,
            ...(item.role ? { role: item.role.trim() } : {}),
          },
        }),
      ),
      this.prisma.match.update({
        where: { id: matchId },
        data: { status: MatchStatus.READY },
      }),
    ]);

    return this.findMatch(matchId);
  }

  async setToss(matchId: string, dto: TossDto) {
    const match = await this.findMatch(matchId);

    if (![match.teamAId, match.teamBId].includes(dto.tossWinnerId)) {
      throw new BadRequestException(
        "Toss winner must be one of the match teams",
      );
    }

    if (match.status === MatchStatus.LIVE) {
      const ballCount = await this.prisma.ballEvent.count({
        where: { matchId, isVoided: false },
      });
      if (ballCount > 0) {
        throw new ConflictException(
          "Toss cannot be changed after the first delivery has been bowled",
        );
      }
      const battingTeamId = this.firstBattingTeam({
        teamAId: match.teamAId,
        teamBId: match.teamBId,
        tossWinnerId: dto.tossWinnerId,
        tossDecision: dto.tossDecision,
      });
      const bowlingTeamId =
        battingTeamId === match.teamAId ? match.teamBId : match.teamAId;

      await this.prisma.$transaction(async (client) => {
        await client.match.update({
          where: { id: matchId },
          data: {
            tossWinnerId: dto.tossWinnerId,
            tossDecision: dto.tossDecision,
          },
        });
        await client.innings.updateMany({
          where: { matchId, inningsNumber: 1 },
          data: { battingTeamId, bowlingTeamId },
        });
        await client.matchState.updateMany({
          where: { matchId },
          data: { battingTeamId, bowlingTeamId },
        });
      });
      return this.findMatch(matchId);
    }

    this.assertNotLive(match.status);

    return this.prisma.match.update({
      where: { id: matchId },
      data: {
        tossWinnerId: dto.tossWinnerId,
        tossDecision: dto.tossDecision,
      },
      include: matchInclude,
    });
  }

  async assignScorer(
    matchId: string,
    dto: AssignScorerDto,
    actorUserId?: string,
  ) {
    const scorer = await this.prisma.user.findUnique({
      where: { id: dto.scorerId },
      select: { id: true, role: true },
    });

    if (!scorer) throw new NotFoundException("Scorer not found");
    if (
      scorer.role !== UserRole.SCORER &&
      scorer.role !== UserRole.ORGANIZER &&
      scorer.role !== UserRole.SUPER_ADMIN
    ) {
      throw new BadRequestException("Assigned user cannot score matches");
    }

    const updated = await this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      const existing = await client.match.findUnique({
        where: { id: matchId },
        select: { scorerId: true, scorerEpoch: true },
      });
      if (!existing) throw new NotFoundException("Match not found");

      const nextMatch = await client.match.update({
        where: { id: matchId },
        data: {
          scorerId: scorer.id,
          scorerEpoch: { increment: 1 },
        },
        include: matchInclude,
      });

      await client.auditLog.create({
        data: {
          actorUserId: actorUserId ?? null,
          action: "ASSIGN_SCORER",
          entityType: "Match",
          entityId: matchId,
          matchId,
          before: {
            scorerId: existing.scorerId,
            scorerEpoch: existing.scorerEpoch,
          },
          after: { scorerId: scorer.id, scorerEpoch: nextMatch.scorerEpoch },
        },
      });

      return nextMatch;
    });

    return updated;
  }

  async start(matchId: string, user: AuthenticatedUser) {
    const match = await this.findMatch(matchId);
    this.assertCanView(user, match);

    if (
      match.status !== MatchStatus.READY &&
      match.status !== MatchStatus.DRAFT
    ) {
      throw new ConflictException(
        "Match cannot be started from its current status",
      );
    }
    if (!match.tossWinnerId || !match.tossDecision) {
      throw new BadRequestException("Toss must be recorded before starting");
    }
    if (!match.scorerId) {
      throw new BadRequestException("Scorer must be assigned before starting");
    }
    if (match.players.length < 2) {
      throw new BadRequestException(
        "Playing XI must be selected before starting",
      );
    }

    const battingTeamId = this.firstBattingTeam(match);
    const bowlingTeamId =
      battingTeamId === match.teamAId ? match.teamBId : match.teamAId;

    const startedAt = new Date();
    const startedAtIso = startedAt.toISOString();

    const initialBallsRemaining = maxLegalBalls(resolveMatchRules(match));

    await this.prisma.$transaction(async (client) => {
      const innings = await client.innings.upsert({
        where: {
          matchId_inningsNumber: {
            matchId,
            inningsNumber: 1,
          },
        },
        update: {
          battingTeamId,
          bowlingTeamId,
          status: "LIVE",
          startedAt,
        },
        create: {
          matchId,
          inningsNumber: 1,
          battingTeamId,
          bowlingTeamId,
          status: "LIVE",
          startedAt,
        },
      });

      await client.match.update({
        where: { id: matchId },
        data: { status: MatchStatus.LIVE },
      });

      const initialTimingSnapshot = {
        inningsNumber: 1,
        matchStartedAt: startedAtIso,
        inningsStartedAt: startedAtIso,
        pausedAt: null,
        accumulatedPauseMs: 0,
      };

      await client.matchState.upsert({
        where: { matchId },
        update: {
          inningsId: innings.id,
          battingTeamId,
          bowlingTeamId,
          score: 0,
          wickets: 0,
          legalBalls: 0,
          oversText: "0.0",
          target: null,
          requiredRuns: null,
          ballsRemaining: initialBallsRemaining,
          status: MatchStatus.LIVE,
          snapshot: initialTimingSnapshot,
        },
        create: {
          matchId,
          inningsId: innings.id,
          battingTeamId,
          bowlingTeamId,
          score: 0,
          wickets: 0,
          legalBalls: 0,
          oversText: "0.0",
          ballsRemaining: initialBallsRemaining,
          status: MatchStatus.LIVE,
          snapshot: initialTimingSnapshot,
        },
      });

      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "START_MATCH",
          entityType: "Match",
          entityId: matchId,
          matchId,
          before: { status: match.status },
          after: { status: MatchStatus.LIVE, inningsNumber: 1 },
        },
      });
    });

    return this.findMatch(matchId);
  }

  async complete(matchId: string, user: AuthenticatedUser) {
    const match = await this.findMatch(matchId);
    this.assertCanView(user, match);

    if (
      match.status === MatchStatus.COMPLETED ||
      match.status === MatchStatus.FINAL
    ) {
      throw new ConflictException("Match is already completed");
    }
    if (
      match.status !== MatchStatus.LIVE &&
      match.status !== MatchStatus.INNINGS_BREAK
    ) {
      throw new ConflictException(
        "Match cannot be completed from its current status",
      );
    }

    const totalBalls = await this.prisma.ballEvent.count({
      where: { matchId, isVoided: false },
    });
    if (totalBalls === 0 || match.innings.length < 2) {
      throw new ConflictException(
        "Both innings must be played before completing the match (use abandon for undecided matches)",
      );
    }

    const resultMessage = await this.computeMatchResultMessage(match);

    await this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      await client.match.update({
        where: { id: matchId },
        data: {
          status: MatchStatus.COMPLETED,
          resultMessage,
          version: { increment: 1 },
        },
      });

      await client.innings.updateMany({
        where: { matchId, status: "LIVE" },
        data: { status: "COMPLETED", endedAt: new Date() },
      });

      const existingSnapshot =
        match.matchState?.snapshot &&
        typeof match.matchState.snapshot === "object" &&
        !Array.isArray(match.matchState.snapshot)
          ? (match.matchState.snapshot as Record<string, unknown>)
          : {};

      await client.matchState.updateMany({
        where: { matchId },
        data: {
          status: MatchStatus.COMPLETED,
          snapshot: {
            ...existingSnapshot,
            resultMessage,
            completedAt: new Date().toISOString(),
            previousStatus: match.status,
          },
        },
      });

      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "COMPLETE_MATCH",
          entityType: "Match",
          entityId: matchId,
          matchId,
          before: { status: match.status },
          after: { status: MatchStatus.COMPLETED, resultMessage },
        },
      });
    });

    await this.statsService.finalizeMatchStats(matchId, user.id);
    return this.findMatch(matchId);
  }

  async startChase(matchId: string, user: AuthenticatedUser) {
    await this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      const match = await client.match.findUnique({
        where: { id: matchId },
        include: matchInclude,
      });
      if (!match) throw new NotFoundException("Match not found");
      this.assertCanView(user, match);
      const first = match.innings.find(
        (innings) => innings.inningsNumber === 1,
      );
      if (
        match.status !== MatchStatus.INNINGS_BREAK ||
        first?.status !== "COMPLETED" ||
        match.innings.length !== 1 ||
        !match.matchState
      ) {
        throw new ConflictException(
          "The completed first innings is required to start the chase",
        );
      }
      const snapshot = match.matchState.snapshot as unknown as MatchState;
      const rules = {
        ...standardRules,
        ...(match.rulesProfile as object),
        maxOvers: match.overs,
      };
      const state = createChaseState(
        {
          ...snapshot,
          inningsNumber: 1,
          score: match.matchState.score,
          battingTeamId: first.battingTeamId,
          bowlingTeamId: first.bowlingTeamId,
          isInningsComplete: true,
        },
        rules,
      );
      const prevSnapshotObj =
        match.matchState.snapshot &&
        typeof match.matchState.snapshot === "object" &&
        !Array.isArray(match.matchState.snapshot)
          ? (match.matchState.snapshot as Record<string, unknown>)
          : {};
      const matchStartedAt =
        typeof prevSnapshotObj.matchStartedAt === "string"
          ? prevSnapshotObj.matchStartedAt
          : (first.startedAt?.toISOString() ?? new Date().toISOString());
      const accumulatedPauseMs =
        typeof prevSnapshotObj.accumulatedPauseMs === "number"
          ? prevSnapshotObj.accumulatedPauseMs
          : 0;
      const chaseStartedAt = new Date();
      const chaseStartedAtIso = chaseStartedAt.toISOString();

      const innings = await client.innings.create({
        data: {
          matchId,
          inningsNumber: 2,
          battingTeamId: first.bowlingTeamId,
          bowlingTeamId: first.battingTeamId,
          target: state.target,
          status: "LIVE",
          startedAt: chaseStartedAt,
        },
      });
      const chaseSnapshot = {
        ...(stateSnapshotJson(state) as Record<string, unknown>),
        matchStartedAt,
        inningsStartedAt: chaseStartedAtIso,
        pausedAt: null,
        accumulatedPauseMs,
      } as Prisma.InputJsonValue;
      await client.matchState.update({
        where: { matchId },
        data: {
          inningsId: innings.id,
          battingTeamId: innings.battingTeamId,
          bowlingTeamId: innings.bowlingTeamId,
          score: 0,
          wickets: 0,
          legalBalls: 0,
          countedBalls: 0,
          oversText: state.oversText,
          strikerId: null,
          nonStrikerId: null,
          bowlerId: null,
          target: state.target,
          requiredRuns: state.requiredRuns,
          ballsRemaining: state.ballsRemaining,
          freeHitPending: false,
          awaitingNewBatter: false,
          vacantEnd: null,
          status: "LIVE",
          snapshot: chaseSnapshot,
        },
      });
      await client.match.update({
        where: { id: matchId },
        data: { status: "LIVE" },
      });
      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "START_CHASE",
          entityType: "Match",
          entityId: matchId,
          matchId,
          after: stateSnapshotJson(state),
        },
      });
    });
    return this.findMatch(matchId);
  }

  async finalize(matchId: string, user: AuthenticatedUser) {
    const updated = await this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      const match = await client.match.findUnique({ where: { id: matchId } });
      if (!match) throw new NotFoundException("Match not found");
      if (
        match.status !== MatchStatus.COMPLETED &&
        match.status !== MatchStatus.PROVISIONAL &&
        match.status !== MatchStatus.ABANDONED
      ) {
        throw new ConflictException(
          "Match must be completed, provisional, or abandoned before finalizing",
        );
      }

      const fullMatch = await client.match.findUnique({
        where: { id: matchId },
        include: matchInclude,
      });
      const resultMessage =
        match.resultMessage ??
        (fullMatch && fullMatch.innings.length >= 2
          ? await this.computeMatchResultMessage(fullMatch, client)
          : match.status === MatchStatus.ABANDONED
            ? "Match abandoned"
            : null);

      const nextRevision = match.publishedRevision + 1;
      const result = await client.match.update({
        where: { id: matchId },
        data: {
          status: MatchStatus.FINAL,
          finalizedAt: new Date(),
          finalizedById: user.id,
          publishedRevision: nextRevision,
          ...(resultMessage ? { resultMessage } : {}),
          version: { increment: 1 },
        },
        include: matchInclude,
      });

      await client.matchState.updateMany({
        where: { matchId },
        data: { status: MatchStatus.FINAL },
      });

      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "FINALIZE_MATCH",
          entityType: "Match",
          entityId: matchId,
          matchId,
          before: {
            status: match.status,
            publishedRevision: match.publishedRevision,
          },
          after: { status: MatchStatus.FINAL, publishedRevision: nextRevision },
        },
      });

      return result;
    });

    await this.statsService.finalizeMatchStats(matchId, user.id);
    return updated;
  }

  async reopen(matchId: string, user: AuthenticatedUser, reason: string) {
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      throw new BadRequestException(
        "A reopen reason (at least 3 characters) is required",
      );
    }

    return this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      const match = await client.match.findUnique({ where: { id: matchId } });
      if (!match) throw new NotFoundException("Match not found");
      if (
        match.status !== MatchStatus.FINAL &&
        match.status !== MatchStatus.COMPLETED
      ) {
        throw new ConflictException(
          "Only final or completed matches can be reopened",
        );
      }

      const updated = await client.match.update({
        where: { id: matchId },
        data: {
          status: MatchStatus.PROVISIONAL,
          version: { increment: 1 },
        },
        include: matchInclude,
      });

      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "REOPEN_MATCH",
          entityType: "Match",
          entityId: matchId,
          matchId,
          before: { status: match.status },
          after: { status: MatchStatus.PROVISIONAL, reason: cleanReason },
        },
      });

      return updated;
    });
  }

  async pause(matchId: string, user: AuthenticatedUser, reason: string) {
    const cleanReason = reason.trim() || "Match paused";
    return this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      const match = await client.match.findUnique({
        where: { id: matchId },
        include: { matchState: true },
      });
      if (!match) throw new NotFoundException("Match not found");
      if (match.status !== MatchStatus.LIVE) {
        throw new ConflictException("Only live matches can be paused");
      }

      const pausedAtIso = new Date().toISOString();
      if (match.matchState) {
        const snap =
          match.matchState.snapshot &&
          typeof match.matchState.snapshot === "object" &&
          !Array.isArray(match.matchState.snapshot)
            ? (match.matchState.snapshot as Record<string, unknown>)
            : {};
        await client.matchState.updateMany({
          where: { matchId },
          data: {
            status: MatchStatus.PAUSED,
            snapshot: {
              ...snap,
              pausedAt: pausedAtIso,
            },
          },
        });
      }

      const updated = await client.match.update({
        where: { id: matchId },
        data: { status: MatchStatus.PAUSED, version: { increment: 1 } },
        include: matchInclude,
      });

      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "MATCH_PAUSED",
          entityType: "Match",
          entityId: matchId,
          matchId,
          before: { status: MatchStatus.LIVE },
          after: { status: MatchStatus.PAUSED, reason: cleanReason },
        },
      });

      return updated;
    });
  }

  async resume(matchId: string, user: AuthenticatedUser) {
    return this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      const match = await client.match.findUnique({
        where: { id: matchId },
        include: { matchState: true },
      });
      if (!match) throw new NotFoundException("Match not found");
      if (match.status !== MatchStatus.PAUSED) {
        throw new ConflictException("Only paused matches can be resumed");
      }

      if (match.matchState) {
        const snap =
          match.matchState.snapshot &&
          typeof match.matchState.snapshot === "object" &&
          !Array.isArray(match.matchState.snapshot)
            ? (match.matchState.snapshot as Record<string, unknown>)
            : {};
        const prevPauseMs =
          typeof snap.accumulatedPauseMs === "number"
            ? snap.accumulatedPauseMs
            : 0;
        const pausedAtMs =
          typeof snap.pausedAt === "string" ? Date.parse(snap.pausedAt) : NaN;
        const deltaMs = Number.isFinite(pausedAtMs)
          ? Math.max(0, Date.now() - pausedAtMs)
          : 0;
        await client.matchState.updateMany({
          where: { matchId },
          data: {
            status: MatchStatus.LIVE,
            snapshot: {
              ...snap,
              pausedAt: null,
              accumulatedPauseMs: prevPauseMs + deltaMs,
            },
          },
        });
      }

      const updated = await client.match.update({
        where: { id: matchId },
        data: { status: MatchStatus.LIVE, version: { increment: 1 } },
        include: matchInclude,
      });

      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "MATCH_RESUMED",
          entityType: "Match",
          entityId: matchId,
          matchId,
          before: { status: MatchStatus.PAUSED },
          after: { status: MatchStatus.LIVE },
        },
      });

      return updated;
    });
  }

  private async findMatch(matchId: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: matchInclude,
    });
    if (!match) throw new NotFoundException("Match not found");
    return match;
  }

  private assertCanView(
    user: AuthenticatedUser,
    match: Awaited<ReturnType<MatchesService["findMatch"]>>,
  ): void {
    if (user.role === UserRole.SUPER_ADMIN) return;
    if (match.createdById === user.id) return;
    if (match.scorerId === user.id) return;
    throw new ForbiddenException("No access to this match");
  }

  private assertNotLive(status: MatchStatus): void {
    if (status !== MatchStatus.DRAFT && status !== MatchStatus.READY) {
      throw new ConflictException(
        "Match cannot be changed in its current status",
      );
    }
  }

  private async computeMatchResultMessage(
    match: Awaited<ReturnType<MatchesService["findMatch"]>>,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<string> {
    return computeSharedMatchResultMessage(match, client);
  }

  private firstBattingTeam(match: {
    teamAId: string;
    teamBId: string;
    tossWinnerId: string | null;
    tossDecision: TossDecision | null;
  }): string {
    return determineFirstBattingTeam(match);
  }

  private matchUpdateData(
    dto: UpdateMatchDto,
    existingRulesProfile?: Prisma.JsonValue,
  ): Prisma.MatchUpdateInput {
    const existingRules =
      existingRulesProfile &&
      typeof existingRulesProfile === "object" &&
      !Array.isArray(existingRulesProfile)
        ? existingRulesProfile
        : {};
    const rulesProfile =
      dto.overs || dto.rulesProfile
        ? {
            ...defaultRuleProfile,
            ...existingRules,
            ...(dto.overs ? { maxOvers: dto.overs } : {}),
            ...dto.rulesProfile,
          }
        : undefined;

    return {
      ...(dto.teamAId ? { teamA: { connect: { id: dto.teamAId } } } : {}),
      ...(dto.teamBId ? { teamB: { connect: { id: dto.teamBId } } } : {}),
      ...(dto.venue ? { venue: dto.venue.trim() } : {}),
      ...(dto.overs ? { overs: dto.overs } : {}),
      ...(dto.matchType ? { matchType: dto.matchType.trim() } : {}),
      ...(dto.visibility ? { visibility: dto.visibility } : {}),
      ...(rulesProfile ? { rulesProfile } : {}),
    };
  }

  private async uniqueMatchCode(teamA: string, teamB: string): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateMatchCode(teamA, teamB);
      const existing = await this.prisma.match.findUnique({
        where: { matchCode: code },
        select: { id: true },
      });
      if (!existing) return code;
    }
    throw new ConflictException("Could not generate a unique match code");
  }
}
