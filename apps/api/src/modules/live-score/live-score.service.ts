import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MatchVisibility, UserRole } from "@prisma/client";
import { generateScorecard } from "cricengine";

import { PrismaService } from "../../database/prisma.service";
import {
  dbEventToCore,
  resolveMatchRules,
  sortBallEvents,
} from "../scoring/event-mapper";
import { LiveScoreEvent, LiveScoreGateway } from "./live-score.gateway";

@Injectable()
export class LiveScoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: LiveScoreGateway,
  ) {}

  async getLiveScore(
    matchCode: string,
    viewer?: { id: string; role: UserRole },
  ) {
    const match = await this.findLiveMatch(matchCode);
    this.assertVisibilityAccess(match, viewer);
    return this.toLivePayload(match);
  }

  async getScorecard(
    matchCode: string,
    viewer?: { id: string; role: UserRole },
  ) {
    const match = await this.prisma.match.findUnique({
      where: { matchCode },
      select: {
        id: true,
        matchCode: true,
        status: true,
        resultMessage: true,
        overs: true,
        rulesProfile: true,
        visibility: true,
        createdById: true,
        scorerId: true,
        teamA: { select: { id: true, name: true, shortName: true } },
        teamB: { select: { id: true, name: true, shortName: true } },
        innings: { orderBy: { inningsNumber: "asc" } },
      },
    });

    if (!match) throw new NotFoundException("Match not found");
    this.assertVisibilityAccess(match, viewer);

    const rules = resolveMatchRules(match);
    const events = await this.prisma.ballEvent.findMany({
      where: { matchId: match.id, isVoided: false },
      orderBy: [{ inningsId: "asc" }, { sequenceNumber: "asc" }],
    });

    const eventsByInnings = new Map<string, typeof events>();
    for (const ev of events) {
      const list = eventsByInnings.get(ev.inningsId) ?? [];
      list.push(ev);
      eventsByInnings.set(ev.inningsId, list);
    }

    const teamName = (teamId: string) =>
      teamId === match.teamA?.id
        ? match.teamA.name
        : (match.teamB?.name ?? teamId);

    const inningsCards = (match.innings ?? []).map((inn) => {
      const innEvents = sortBallEvents(eventsByInnings.get(inn.id) ?? []).map(
        dbEventToCore,
      );
      return {
        inningsId: inn.id,
        inningsNumber: inn.inningsNumber,
        battingTeamId: inn.battingTeamId,
        battingTeamName: teamName(inn.battingTeamId),
        bowlingTeamId: inn.bowlingTeamId,
        bowlingTeamName: teamName(inn.bowlingTeamId),
        target: inn.target,
        ...generateScorecard({ events: innEvents, rules }),
      };
    });

    const latest =
      inningsCards.length > 0
        ? inningsCards[inningsCards.length - 1]!
        : generateScorecard({
            events: sortBallEvents(events).map(dbEventToCore),
            rules,
          });

    return {
      matchCode: match.matchCode,
      status: match.status,
      resultMessage: match.resultMessage,
      teamA: match.teamA,
      teamB: match.teamB,
      ...latest,
      innings: inningsCards,
    };
  }

  async getCommentary(
    matchCode: string,
    viewer?: { id: string; role: UserRole },
  ) {
    const match = await this.prisma.match.findUnique({
      where: { matchCode },
      select: {
        id: true,
        visibility: true,
        createdById: true,
        scorerId: true,
      },
    });

    if (!match) throw new NotFoundException("Match not found");
    this.assertVisibilityAccess(match, viewer);

    const events = await this.prisma.ballEvent.findMany({
      where: { matchId: match.id, isVoided: false },
      include: { innings: { select: { inningsNumber: true } } },
    });

    return [...events]
      .sort((a, b) => {
        const innDiff =
          (b.innings?.inningsNumber ?? 1) - (a.innings?.inningsNumber ?? 1);
        if (innDiff !== 0) return innDiff;
        const orderDiff =
          (b.deliveryOrder ?? b.sequenceNumber) -
          (a.deliveryOrder ?? a.sequenceNumber);
        if (orderDiff !== 0) return orderDiff;
        return b.sequenceNumber - a.sequenceNumber;
      })
      .slice(0, 60)
      .map((e) => ({
        id: e.id,
        inningsId: e.inningsId,
        inningsNumber: e.innings?.inningsNumber ?? 1,
        sequenceNumber: e.sequenceNumber,
        overNumber: e.overNumber,
        ballInOver: e.ballInOver,
        legalBallNumber: e.legalBallNumber,
        strikerId: e.strikerId,
        nonStrikerId: e.nonStrikerId,
        bowlerId: e.bowlerId,
        runsBatter: e.runsBatter,
        extrasType: e.extrasType,
        extrasRuns: e.extrasRuns,
        associatedExtrasType: e.associatedExtrasType,
        associatedExtrasRuns: e.associatedExtrasRuns,
        newBatterId: e.newBatterId,
        isLegalBall: e.isLegalBall,
        wicketType: e.wicketType,
        outPlayerId: e.outPlayerId,
        fielderId: e.fielderId,
        createdAt: e.createdAt,
      }));
  }

  async emitMatchUpdate(matchId: string, event: LiveScoreEvent): Promise<void> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { matchCode: true },
    });

    if (!match) return;

    const liveMatch = await this.findLiveMatch(match.matchCode);
    const payload = this.toLivePayload(liveMatch);
    this.gateway.emitToMatch(match.matchCode, event, payload);
  }

  async publishOutbox(matchId: string): Promise<void> {
    const messages = await this.prisma.outboxMessage.findMany({
      where: { matchId, publishedAt: null },
      orderBy: { createdAt: "asc" },
    });

    for (const msg of messages) {
      await this.emitMatchUpdate(matchId, msg.topic as LiveScoreEvent);
      await this.prisma.outboxMessage.update({
        where: { id: msg.id },
        data: { publishedAt: new Date() },
      });
    }
  }

  private async findLiveMatch(matchCode: string) {
    const match = await this.prisma.match.findUnique({
      where: { matchCode },
      include: {
        teamA: true,
        teamB: true,
        matchState: true,
        innings: { orderBy: { inningsNumber: "asc" } },
      },
    });
    if (!match) throw new NotFoundException("Match not found");
    return match;
  }

  private toLivePayload(
    match: Awaited<ReturnType<LiveScoreService["findLiveMatch"]>>,
  ) {
    const battingTeam = match.matchState?.battingTeamId
      ? match.matchState.battingTeamId === match.teamAId
        ? match.teamA
        : match.teamB
      : null;

    const firstInnings = match.innings[0];
    const currentInnings =
      match.innings.find((i) => i.id === match.matchState?.inningsId) ??
      match.innings[match.innings.length - 1];
    const snap =
      match.matchState?.snapshot &&
      typeof match.matchState.snapshot === "object" &&
      !Array.isArray(match.matchState.snapshot)
        ? (match.matchState.snapshot as Record<string, unknown>)
        : {};
    const startedAt =
      (typeof snap.matchStartedAt === "string"
        ? snap.matchStartedAt
        : firstInnings?.startedAt?.toISOString()) ?? null;
    const inningsStartedAt =
      (typeof snap.inningsStartedAt === "string"
        ? snap.inningsStartedAt
        : currentInnings?.startedAt?.toISOString()) ?? null;
    const pausedAt = typeof snap.pausedAt === "string" ? snap.pausedAt : null;
    const accumulatedPauseMs =
      typeof snap.accumulatedPauseMs === "number" ? snap.accumulatedPauseMs : 0;
    const endedAt =
      match.status === "COMPLETED" ||
      match.status === "FINAL" ||
      match.status === "ABANDONED" ||
      match.status === "INNINGS_BREAK"
        ? (currentInnings?.endedAt?.toISOString() ?? null)
        : null;

    return {
      matchCode: match.matchCode,
      status: match.status,
      resultMessage: match.resultMessage ?? null,
      visibility: match.visibility,
      version: (match as { version?: number }).version ?? 1,
      publishedRevision: match.publishedRevision,
      updatedAt: match.matchState?.updatedAt ?? match.updatedAt,
      startedAt,
      inningsStartedAt,
      endedAt,
      pausedAt,
      accumulatedPauseMs,
      teamA: {
        id: match.teamA.id,
        name: match.teamA.name,
        shortName: match.teamA.shortName,
      },
      teamB: {
        id: match.teamB.id,
        name: match.teamB.name,
        shortName: match.teamB.shortName,
      },
      battingTeam: battingTeam?.name ?? null,
      score: match.matchState?.score ?? 0,
      wickets: match.matchState?.wickets ?? 0,
      oversText: match.matchState?.oversText ?? "0.0",
      target: match.matchState?.target ?? null,
      requiredRuns: match.matchState?.requiredRuns ?? null,
      ballsRemaining: match.matchState?.ballsRemaining ?? null,
      snapshot: match.matchState?.snapshot ?? null,
    };
  }

  private assertVisibilityAccess(
    match: {
      visibility?: MatchVisibility;
      createdById?: string;
      scorerId?: string | null;
    },
    viewer?: { id: string; role: UserRole },
  ): void {
    if (match.visibility !== MatchVisibility.PRIVATE) return;
    if (!viewer) {
      throw new ForbiddenException("Private match requires authorized access");
    }
    if (viewer.role === UserRole.SUPER_ADMIN) return;
    if (match.createdById === viewer.id || match.scorerId === viewer.id) return;
    throw new ForbiddenException("No access to private match");
  }
}
