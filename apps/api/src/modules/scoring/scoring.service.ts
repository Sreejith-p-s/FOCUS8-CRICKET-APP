import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  BallEvent as PrismaBallEvent,
  CorrectionType,
  MatchStatus,
  Prisma,
} from "@prisma/client";
import {
  applyBallEvent,
  calculateBallPosition,
  closeInningsState,
  generateScorecard,
  previewCorrectionReplay,
  recalculateFromEvents,
  type BallEvent,
  type MatchState,
  type RuleProfile,
} from "cricengine";
import { createHash } from "node:crypto";

import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { lockMatch } from "../../database/match-lock";
import { PrismaService } from "../../database/prisma.service";
import { LiveScoreService } from "../live-score/live-score.service";
import { StatsService } from "../stats/stats.service";
import { CorrectBallDto } from "./dto/correct-ball.dto";
import { EndInningsDto } from "./dto/end-innings.dto";
import { ScoreBallDto } from "./dto/score-ball.dto";
import {
  computeMatchResultMessage,
  dbEventToCore,
  dtoToCoreEvent,
  resolveMatchRules,
  sortBallEvents,
  stateSnapshotJson,
} from "./event-mapper";

type ActiveScoringContext = {
  match: {
    id: string;
    status: MatchStatus;
    rulesProfile: Prisma.JsonValue;
    overs: number;
    version: number;
    scorerEpoch: number;
  };
  innings: {
    id: string;
    inningsNumber: number;
    battingTeamId: string;
    bowlingTeamId: string;
    target: number | null;
  };
  state: {
    score: number;
    wickets: number;
    legalBalls: number;
    countedBalls: number;
    oversText: string;
    strikerId: string | null;
    nonStrikerId: string | null;
    bowlerId: string | null;
    target: number | null;
    requiredRuns: number | null;
    ballsRemaining: number | null;
    freeHitPending: boolean;
    awaitingNewBatter: boolean;
    vacantEnd: string | null;
    snapshot: Prisma.JsonValue;
  };
  battingSquadIds?: string[] | undefined;
  bowlingSquadIds?: string[] | undefined;
};

@Injectable()
export class ScoringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly liveScoreService: LiveScoreService,
    @Optional() private readonly statsService?: StatsService,
  ) {}

  async scoreBall(matchId: string, user: AuthenticatedUser, dto: ScoreBallDto) {
    const { savedEvent, result, matchVersion, isMatchCompleted } =
      await this.prisma.$transaction(async (client) => {
        await lockMatch(client, matchId);
        const payloadHash = createHash("sha256")
          .update(
            JSON.stringify({
              inningsId: dto.inningsId,
              strikerId: dto.strikerId,
              nonStrikerId: dto.nonStrikerId,
              bowlerId: dto.bowlerId,
              runsBatter: dto.runsBatter,
              extrasType: dto.extrasType ?? null,
              extrasRuns: dto.extrasRuns,
              associatedExtrasType: dto.associatedExtrasType ?? null,
              associatedExtrasRuns: dto.associatedExtrasRuns ?? 0,
              newBatterId: dto.newBatterId ?? null,
              wicket: dto.wicket
                ? {
                    type: dto.wicket.type,
                    outPlayerId: dto.wicket.outPlayerId,
                    fielderId: dto.wicket.fielderId ?? null,
                  }
                : null,
            }),
          )
          .digest("hex");
        const prior = await client.scoringCommand.findUnique({
          where: { matchId_commandId: { matchId, commandId: dto.commandId } },
        });
        if (prior) {
          if (prior.actorId !== user.id || prior.payloadHash !== payloadHash) {
            throw new ConflictException(
              "Command ID was already used for different input",
            );
          }
          return {
            ...(prior.response as unknown as {
              savedEvent: PrismaBallEvent;
              result: ReturnType<typeof applyBallEvent>;
              matchVersion: number;
            }),
            isMatchCompleted: false,
          };
        }

        const context = await this.activeContext(
          matchId,
          dto.inningsId,
          client,
        );
        this.assertVersionAndEpoch(context.match, dto);
        const rules = resolveMatchRules(context.match);
        const event = dtoToCoreEvent(dto);
        const currentState = this.toCoreState(context);
        const scoringState: MatchState = {
          ...currentState,
          strikerId: currentState.strikerId || event.strikerId,
          nonStrikerId: currentState.nonStrikerId || event.nonStrikerId,
        };
        const result = applyBallEvent({
          currentState: scoringState,
          event,
          rules,
          ...(context.battingSquadIds
            ? { battingSquadIds: context.battingSquadIds }
            : {}),
          ...(context.bowlingSquadIds
            ? { bowlingSquadIds: context.bowlingSquadIds }
            : {}),
        });
        if (result.validationErrors.length > 0) {
          throw new BadRequestException(result.validationErrors);
        }

        const sequenceNumber = await this.nextSequenceNumber(
          client,
          dto.inningsId,
        );
        const ballEvent = await client.ballEvent.create({
          data: this.ballEventCreateData({
            matchId,
            inningsId: dto.inningsId,
            sequenceNumber,
            deliveryOrder: sequenceNumber,
            stateBefore: scoringState,
            normalizedEvent: result.normalizedEvent,
            rawInput: dto,
            createdById: user.id,
            rules,
          }),
        });

        await this.persistState(
          client,
          matchId,
          dto.inningsId,
          result.nextState,
          false,
          context.innings.inningsNumber,
          context.state.snapshot,
        );
        const nextVersion = context.match.version + 1;
        await client.match.update({
          where: { id: matchId },
          data: { version: nextVersion },
        });

        const topic = result.nextState.isInningsComplete
          ? context.innings.inningsNumber >= 2
            ? "match:completed"
            : "match:innings-ended"
          : result.normalizedEvent.wicket
            ? "match:wicket"
            : "match:score-updated";
        await client.outboxMessage.create({
          data: {
            matchId,
            version: nextVersion,
            topic,
            payload: { matchId, version: nextVersion, topic },
          },
        });
        await client.auditLog.create({
          data: {
            actorUserId: user.id,
            action: "SCORE_BALL",
            entityType: "BallEvent",
            entityId: ballEvent.id,
            matchId,
            before: stateSnapshotJson(scoringState),
            after: stateSnapshotJson(result.nextState),
          },
        });

        const response = {
          savedEvent: ballEvent,
          result,
          matchVersion: nextVersion,
        };
        await client.scoringCommand.create({
          data: {
            matchId,
            commandId: dto.commandId,
            actorId: user.id,
            payloadHash,
            response: JSON.parse(
              JSON.stringify(response),
            ) as Prisma.InputJsonValue,
          },
        });
        return {
          ...response,
          isMatchCompleted:
            result.nextState.isInningsComplete &&
            context.innings.inningsNumber >= 2,
        };
      });

    if (isMatchCompleted) {
      await this.safeSyncMatchStats(matchId, user.id, true);
    }
    await this.safePublishOutbox(matchId);

    return {
      event: savedEvent,
      matchState: result.nextState,
      displayEvent: result.displayEvent,
      matchVersion,
    };
  }

  async undoLastBall(
    matchId: string,
    user: AuthenticatedUser,
    options?: { expectedVersion?: number; scorerEpoch?: number },
  ) {
    const rebuilt = await this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      const lastEvent = client.ballEvent.findMany
        ? await (async () => {
            const activeEvents = await client.ballEvent.findMany({
              where: { matchId, isVoided: false },
              include: { innings: { select: { inningsNumber: true } } },
            });
            if (activeEvents.length === 0) return null;
            return [...activeEvents].sort((a, b) => {
              const innDiff =
                (b.innings?.inningsNumber ?? 1) -
                (a.innings?.inningsNumber ?? 1);
              if (innDiff !== 0) return innDiff;
              const orderDiff =
                (b.deliveryOrder ?? b.sequenceNumber) -
                (a.deliveryOrder ?? a.sequenceNumber);
              if (orderDiff !== 0) return orderDiff;
              return b.sequenceNumber - a.sequenceNumber;
            })[0]!;
          })()
        : await client.ballEvent.findFirst({
            where: { matchId, isVoided: false },
            orderBy: [
              { innings: { inningsNumber: "desc" } },
              { sequenceNumber: "desc" },
            ],
          });

      if (!lastEvent) throw new NotFoundException("No ball event to undo");

      const match = await client.match.findUnique({
        where: { id: matchId },
        select: { id: true, status: true, version: true, scorerEpoch: true },
      });
      if (!match) throw new NotFoundException("Match not found");
      if (match.status === MatchStatus.FINAL) {
        throw new ConflictException(
          "Finalized match must be reopened before undo",
        );
      }
      if (options) {
        this.assertVersionAndEpoch(match, options);
      }

      const res = await this.rebuildAfterChange(
        matchId,
        lastEvent.inningsId,
        {
          type: CorrectionType.VOID_BALL,
          targetEventId: lastEvent.id,
          reason: "Undo last ball",
          createdById: user.id,
          voidEventId: lastEvent.id,
        },
        client,
      );

      const nextVersion = match.version + 1;
      await client.match.update({
        where: { id: matchId },
        data: { version: nextVersion },
      });

      return {
        ...res,
        matchVersion: nextVersion,
        isMatchCompleted:
          res.matchState.isInningsComplete && res.matchState.inningsNumber >= 2,
      };
    });

    await this.safeSyncMatchStats(matchId, user.id, rebuilt.isMatchCompleted);
    await this.safeEmitMatchUpdate(matchId, "match:correction-made");
    return rebuilt;
  }

  async correctBall(
    matchId: string,
    user: AuthenticatedUser,
    dto: CorrectBallDto & { resolutionMode?: "STRICT" | "REALIGN_STRIKE" },
  ) {
    const rebuilt = await this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);

      const target = await client.ballEvent.findFirst({
        where: { id: dto.targetEventId, matchId, isVoided: false },
      });
      if (!target) throw new NotFoundException("Target ball event not found");
      if (target.inningsId !== dto.inningsId) {
        throw new BadRequestException(
          "Correction must belong to the target innings",
        );
      }

      const context = await this.activeContext(
        matchId,
        dto.inningsId,
        client,
        true,
      );
      if (context.match.status === MatchStatus.FINAL) {
        throw new ConflictException(
          "Finalized match must be reopened before editing",
        );
      }
      this.assertVersionAndEpoch(context.match, dto);

      const rules = resolveMatchRules(context.match);
      const replacement = dtoToCoreEvent(dto);
      const rawEvents = await client.ballEvent.findMany({
        where: { matchId, inningsId: dto.inningsId, isVoided: false },
      });
      const ordered = sortBallEvents(rawEvents);
      const targetOrder = target.deliveryOrder ?? target.sequenceNumber;

      const previewEvents: BallEvent[] = ordered.map((e) =>
        e.id === target.id
          ? {
              ...replacement,
              id: e.id,
              matchId: e.matchId,
              inningsId: e.inningsId,
              sequenceNumber: e.deliveryOrder ?? e.sequenceNumber,
            }
          : {
              ...dbEventToCore(e),
              sequenceNumber: e.deliveryOrder ?? e.sequenceNumber,
            },
      );

      const initialState = this.cleanInningsBaseline(
        context.innings,
        previewEvents[0]?.strikerId ?? dto.strikerId,
        previewEvents[0]?.nonStrikerId ?? dto.nonStrikerId,
      );
      const preview = previewCorrectionReplay({
        initialState,
        events: previewEvents,
        rules,
        targetSequenceNumber: targetOrder,
        resolutionMode: dto.resolutionMode ?? "STRICT",
      });

      if (preview.hasConflicts && dto.resolutionMode !== "REALIGN_STRIKE") {
        throw new ConflictException({
          message: "Correction causes downstream attribution conflicts",
          conflicts: preview.conflicts,
        });
      }

      const correction = await client.correctionEvent.create({
        data: {
          matchId,
          inningsId: target.inningsId,
          type: CorrectionType.EDIT_BALL,
          targetEventId: target.id,
          createdById: user.id,
          before: dbEventToCore(target),
          after: this.dtoJson(dto),
          ...(dto.reason ? { reason: dto.reason } : {}),
        },
      });

      await client.ballEvent.update({
        where: { id: target.id },
        data: { isVoided: true, voidedByEventId: correction.id },
      });

      const sequenceNumber = await this.nextSequenceNumber(
        client,
        dto.inningsId,
      );
      const stateBeforeTarget = this.cleanInningsBaseline(
        context.innings,
        dto.strikerId,
        dto.nonStrikerId,
      );
      const normalizedReplacement = applyBallEvent({
        currentState: {
          ...stateBeforeTarget,
          strikerId: replacement.strikerId,
          nonStrikerId: replacement.nonStrikerId,
        },
        event: replacement,
        rules,
      });
      if (normalizedReplacement.validationErrors.length > 0) {
        throw new BadRequestException(normalizedReplacement.validationErrors);
      }

      await client.ballEvent.create({
        data: this.ballEventCreateData({
          matchId,
          inningsId: dto.inningsId,
          sequenceNumber,
          deliveryOrder: targetOrder,
          stateBefore: stateBeforeTarget,
          normalizedEvent: normalizedReplacement.normalizedEvent,
          rawInput: dto,
          createdById: user.id,
          rules,
        }),
      });

      // If REALIGN_STRIKE was selected, update subsequent active events' striker/nonStriker to match resolved stream
      if (dto.resolutionMode === "REALIGN_STRIKE") {
        for (const resolved of preview.resolvedEvents) {
          if (
            resolved.id &&
            resolved.id !== target.id &&
            (resolved.sequenceNumber ?? 0) > targetOrder
          ) {
            await client.ballEvent.update({
              where: { id: resolved.id },
              data: {
                strikerId: resolved.strikerId,
                nonStrikerId: resolved.nonStrikerId,
              },
            });
          }
        }
      }

      const res = await this.rebuildAfterChange(
        matchId,
        dto.inningsId,
        {
          type: CorrectionType.REBUILD_STATE,
          targetEventId: dto.targetEventId,
          reason: dto.reason ?? "Rebuild after correction",
          createdById: user.id,
        },
        client,
      );

      const nextVersion = context.match.version + 1;
      await client.match.update({
        where: { id: matchId },
        data: { version: nextVersion },
      });

      return {
        ...res,
        matchVersion: nextVersion,
        isMatchCompleted:
          res.matchState.isInningsComplete && res.matchState.inningsNumber >= 2,
      };
    });

    await this.safeSyncMatchStats(matchId, user.id, rebuilt.isMatchCompleted);
    await this.safeEmitMatchUpdate(matchId, "match:correction-made");
    return rebuilt;
  }

  async swapStrike(matchId: string, user: AuthenticatedUser, reason: string) {
    const cleanReason = reason.trim() || "Manual strike correction";
    const result = await this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      const match = await client.match.findUnique({
        where: { id: matchId },
        include: { matchState: true },
      });
      if (!match) throw new NotFoundException("Match not found");
      if (match.status !== MatchStatus.LIVE) {
        throw new ConflictException("Cannot swap strike unless match is live");
      }
      const state = match.matchState;
      if (!state?.strikerId || !state?.nonStrikerId || !state.inningsId) {
        throw new BadRequestException(
          "Active striker and non-striker required",
        );
      }

      const lastBall = await client.ballEvent.findFirst({
        where: { matchId, inningsId: state.inningsId, isVoided: false },
        orderBy: [{ deliveryOrder: "desc" }, { sequenceNumber: "desc" }],
        select: { deliveryOrder: true, sequenceNumber: true },
      });
      const afterOrder = lastBall
        ? (lastBall.deliveryOrder ?? lastBall.sequenceNumber)
        : 0;

      const nextStrikerId = state.nonStrikerId;
      const nextNonStrikerId = state.strikerId;
      const snapshotObj =
        state.snapshot &&
        typeof state.snapshot === "object" &&
        !Array.isArray(state.snapshot)
          ? (state.snapshot as Record<string, unknown>)
          : {};
      const nextSnapshot = {
        ...snapshotObj,
        strikerId: nextStrikerId,
        nonStrikerId: nextNonStrikerId,
      };
      const nextVersion = match.version + 1;

      await client.correctionEvent.create({
        data: {
          matchId,
          inningsId: state.inningsId,
          type: CorrectionType.SWAP_STRIKE,
          reason: cleanReason,
          createdById: user.id,
          before: {
            afterOrder,
            strikerId: state.strikerId,
            nonStrikerId: state.nonStrikerId,
          },
          after: {
            afterOrder,
            strikerId: nextStrikerId,
            nonStrikerId: nextNonStrikerId,
          },
        },
      });

      await client.matchState.update({
        where: { matchId },
        data: {
          strikerId: nextStrikerId,
          nonStrikerId: nextNonStrikerId,
          snapshot: nextSnapshot,
        },
      });
      await client.match.update({
        where: { id: matchId },
        data: { version: nextVersion },
      });
      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "MANUAL_STRIKE_SWAP",
          entityType: "MatchState",
          entityId: matchId,
          matchId,
          before: {
            strikerId: state.strikerId,
            nonStrikerId: state.nonStrikerId,
          },
          after: {
            strikerId: nextStrikerId,
            nonStrikerId: nextNonStrikerId,
            reason: cleanReason,
          },
        },
      });

      return {
        strikerId: nextStrikerId,
        nonStrikerId: nextNonStrikerId,
        matchVersion: nextVersion,
        snapshot: nextSnapshot,
      };
    });

    await this.safeEmitMatchUpdate(matchId, "match:score-updated");
    return result;
  }

  async endInnings(
    matchId: string,
    user: AuthenticatedUser,
    dto: EndInningsDto = {},
  ) {
    const cleanReason = dto.reason?.trim() || "Innings closed by scorer";
    const closed = await this.prisma.$transaction(async (client) => {
      await lockMatch(client, matchId);
      const match = await client.match.findUnique({
        where: { id: matchId },
        select: {
          id: true,
          status: true,
          rulesProfile: true,
          overs: true,
          version: true,
          scorerEpoch: true,
          matchState: {
            select: {
              inningsId: true,
              score: true,
              wickets: true,
              legalBalls: true,
              countedBalls: true,
              oversText: true,
              strikerId: true,
              nonStrikerId: true,
              bowlerId: true,
              target: true,
              requiredRuns: true,
              ballsRemaining: true,
              freeHitPending: true,
              awaitingNewBatter: true,
              vacantEnd: true,
              snapshot: true,
            },
          },
        },
      });
      if (!match) throw new NotFoundException("Match not found");
      if (
        match.status !== MatchStatus.LIVE &&
        match.status !== MatchStatus.PAUSED
      ) {
        throw new ConflictException(
          "Innings can only be ended while match is live or paused",
        );
      }
      this.assertVersionAndEpoch(match, dto);
      if (!match.matchState?.inningsId) {
        throw new ConflictException("Active innings state is missing");
      }

      const innings = await client.innings.findUnique({
        where: { id: match.matchState.inningsId },
        select: {
          id: true,
          inningsNumber: true,
          battingTeamId: true,
          bowlingTeamId: true,
          target: true,
          status: true,
          matchId: true,
        },
      });
      if (
        !innings ||
        innings.matchId !== matchId ||
        innings.status !== "LIVE"
      ) {
        throw new ConflictException("Innings is not live for this match");
      }

      const currentState = this.toCoreState({
        match,
        innings,
        state: match.matchState,
      });
      const nextState = closeInningsState(currentState);
      await this.persistState(
        client,
        matchId,
        innings.id,
        nextState,
        false,
        innings.inningsNumber,
        match.matchState.snapshot,
      );

      const nextVersion = match.version + 1;
      await client.match.update({
        where: { id: matchId },
        data: { version: nextVersion },
      });

      const topic =
        innings.inningsNumber >= 2 ? "match:completed" : "match:innings-ended";
      await client.outboxMessage.create({
        data: {
          matchId,
          version: nextVersion,
          topic,
          payload: { matchId, version: nextVersion, topic },
        },
      });
      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "END_INNINGS",
          entityType: "Innings",
          entityId: innings.id,
          matchId,
          before: stateSnapshotJson(currentState),
          after: {
            ...(stateSnapshotJson(nextState) as Record<string, unknown>),
            reason: cleanReason,
          },
        },
      });

      return {
        matchState: nextState,
        matchVersion: nextVersion,
        status:
          innings.inningsNumber >= 2
            ? MatchStatus.COMPLETED
            : MatchStatus.INNINGS_BREAK,
      };
    });

    if (closed.status === MatchStatus.COMPLETED) {
      await this.safeSyncMatchStats(matchId, user.id, true);
    }
    await this.safePublishOutbox(matchId);
    return closed;
  }

  async previewCorrection(
    matchId: string,
    dto: CorrectBallDto & { resolutionMode?: "STRICT" | "REALIGN_STRIKE" },
  ) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true, rulesProfile: true, overs: true },
    });
    if (!match) throw new NotFoundException("Match not found");

    const innings = await this.prisma.innings.findFirst({
      where: { id: dto.inningsId, matchId },
    });
    if (!innings) throw new NotFoundException("Innings not found");

    const rawEvents = await this.prisma.ballEvent.findMany({
      where: { matchId, inningsId: dto.inningsId, isVoided: false },
    });
    const events = sortBallEvents(rawEvents);

    const targetIndex = events.findIndex((e) => e.id === dto.targetEventId);
    if (targetIndex < 0) {
      throw new NotFoundException("Target ball event not found");
    }
    const target = events[targetIndex]!;
    const targetOrder = target.deliveryOrder ?? target.sequenceNumber;
    const rules = resolveMatchRules(match);
    const replacement = dtoToCoreEvent(dto);

    const coreEvents: BallEvent[] = events.map((e, idx) =>
      idx === targetIndex
        ? {
            ...replacement,
            id: e.id,
            matchId: e.matchId,
            inningsId: e.inningsId,
            sequenceNumber: e.deliveryOrder ?? e.sequenceNumber,
          }
        : {
            ...dbEventToCore(e),
            sequenceNumber: e.deliveryOrder ?? e.sequenceNumber,
          },
    );

    const initialState = this.cleanInningsBaseline(
      innings,
      coreEvents[0]?.strikerId ?? dto.strikerId,
      coreEvents[0]?.nonStrikerId ?? dto.nonStrikerId,
    );

    const preview = previewCorrectionReplay({
      initialState,
      events: coreEvents,
      rules,
      targetSequenceNumber: targetOrder,
      resolutionMode: dto.resolutionMode ?? "STRICT",
    });

    return {
      targetEventId: target.id,
      targetSequenceNumber: targetOrder,
      hasConflicts: preview.hasConflicts,
      conflicts: preview.conflicts,
      previewState: preview.state,
    };
  }

  async events(matchId: string) {
    const raw = await this.prisma.ballEvent.findMany({
      where: { matchId },
      orderBy: [{ inningsId: "asc" }, { sequenceNumber: "asc" }],
    });
    return sortBallEvents(raw);
  }

  async scorecard(matchId: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { rulesProfile: true, overs: true },
    });
    if (!match) throw new NotFoundException("Match not found");

    const rules = resolveMatchRules(match);
    const rawEvents = await this.prisma.ballEvent.findMany({
      where: { matchId, isVoided: false },
      orderBy: [{ inningsId: "asc" }, { sequenceNumber: "asc" }],
    });
    const inningsList = this.prisma.innings?.findMany
      ? await this.prisma.innings.findMany({
          where: { matchId },
          orderBy: { inningsNumber: "asc" },
        })
      : [];

    const eventsByInnings = new Map<string, PrismaBallEvent[]>();
    for (const ev of rawEvents) {
      const group = eventsByInnings.get(ev.inningsId) ?? [];
      group.push(ev);
      eventsByInnings.set(ev.inningsId, group);
    }

    const inningsCards = inningsList.map((inn) => {
      const innEvents = sortBallEvents(eventsByInnings.get(inn.id) ?? []).map(
        dbEventToCore,
      );
      return {
        inningsId: inn.id,
        inningsNumber: inn.inningsNumber,
        battingTeamId: inn.battingTeamId,
        bowlingTeamId: inn.bowlingTeamId,
        target: inn.target,
        ...generateScorecard({ events: innEvents, rules }),
      };
    });

    const latestCard =
      inningsCards.length > 0
        ? inningsCards[inningsCards.length - 1]!
        : generateScorecard({
            events: sortBallEvents(rawEvents).map(dbEventToCore),
            rules,
          });

    return {
      ...latestCard,
      innings: inningsCards,
    };
  }

  private assertVersionAndEpoch(
    match: { version: number; scorerEpoch: number },
    dto: {
      expectedVersion?: number;
      scorerEpoch?: number;
      scoringEpoch?: number;
    },
  ): void {
    if (
      dto.expectedVersion !== undefined &&
      dto.expectedVersion !== match.version
    ) {
      throw new ConflictException(
        `Stale match version: expected ${dto.expectedVersion}, current ${match.version}`,
      );
    }
    const epoch = dto.scorerEpoch ?? dto.scoringEpoch;
    if (epoch !== undefined && epoch !== match.scorerEpoch) {
      throw new ConflictException(
        `Stale scorer epoch: expected ${epoch}, current ${match.scorerEpoch}`,
      );
    }
  }

  private async activeContext(
    matchId: string,
    inningsId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
    allowReviewOrCompleted = false,
  ): Promise<ActiveScoringContext> {
    const [match, innings, state, matchPlayers] = await Promise.all([
      client.match.findUnique({
        where: { id: matchId },
        select: {
          id: true,
          status: true,
          rulesProfile: true,
          overs: true,
          version: true,
          scorerEpoch: true,
        },
      }),
      client.innings.findUnique({
        where: { id: inningsId },
        select: {
          id: true,
          inningsNumber: true,
          battingTeamId: true,
          bowlingTeamId: true,
          target: true,
          status: true,
          matchId: true,
        },
      }),
      client.matchState.findUnique({
        where: { matchId },
        select: {
          score: true,
          wickets: true,
          legalBalls: true,
          countedBalls: true,
          oversText: true,
          strikerId: true,
          nonStrikerId: true,
          bowlerId: true,
          target: true,
          requiredRuns: true,
          ballsRemaining: true,
          freeHitPending: true,
          awaitingNewBatter: true,
          vacantEnd: true,
          snapshot: true,
        },
      }),
      client.matchPlayer?.findMany
        ? client.matchPlayer.findMany({
            where: { matchId },
            select: { teamId: true, playerId: true },
          })
        : Promise.resolve([]),
    ]);

    if (!match) throw new NotFoundException("Match not found");
    if (!allowReviewOrCompleted && match.status !== MatchStatus.LIVE) {
      throw new ConflictException("Cannot score because match is not live");
    }
    if (!innings || innings.matchId !== matchId) {
      throw new ConflictException("Innings does not belong to this match");
    }
    if (!allowReviewOrCompleted && innings.status !== "LIVE") {
      throw new ConflictException("Innings is not live for this match");
    }
    if (!state) throw new ConflictException("Match state is missing");

    const battingSquadIds =
      matchPlayers.length > 0
        ? matchPlayers
            .filter((p) => p.teamId === innings.battingTeamId)
            .map((p) => p.playerId)
        : undefined;
    const bowlingSquadIds =
      matchPlayers.length > 0
        ? matchPlayers
            .filter((p) => p.teamId === innings.bowlingTeamId)
            .map((p) => p.playerId)
        : undefined;

    return {
      match,
      innings,
      state,
      ...(battingSquadIds ? { battingSquadIds } : {}),
      ...(bowlingSquadIds ? { bowlingSquadIds } : {}),
    };
  }

  private cleanInningsBaseline(
    innings: {
      inningsNumber: number;
      battingTeamId: string;
      bowlingTeamId: string;
      target: number | null;
    },
    strikerId: string,
    nonStrikerId: string,
  ): MatchState {
    return {
      inningsNumber: innings.inningsNumber,
      battingTeamId: innings.battingTeamId,
      bowlingTeamId: innings.bowlingTeamId,
      score: 0,
      wickets: 0,
      legalBalls: 0,
      countedBalls: 0,
      oversText: "0.0",
      strikerId,
      nonStrikerId,
      freeHitPending: false,
      awaitingNewBatter: false,
      vacantEnd: null,
      bowlerBalls: {},
      previousOverBowlerId: null,
      awaitingNewBowler: false,
      dismissedBatterIds: [],
      retiredHurtBatterIds: [],
      status: "LIVE",
      isInningsComplete: false,
      lastOver: [],
      ...(innings.target !== null ? { target: innings.target } : {}),
    };
  }

  private toCoreState(context: ActiveScoringContext): MatchState {
    const snapshotObj =
      context.state.snapshot &&
      typeof context.state.snapshot === "object" &&
      !Array.isArray(context.state.snapshot)
        ? (context.state.snapshot as Record<string, unknown>)
        : {};
    const bowlerBalls =
      snapshotObj.bowlerBalls &&
      typeof snapshotObj.bowlerBalls === "object" &&
      !Array.isArray(snapshotObj.bowlerBalls)
        ? (snapshotObj.bowlerBalls as Record<string, number>)
        : {};

    const state: MatchState = {
      inningsNumber: context.innings.inningsNumber,
      battingTeamId: context.innings.battingTeamId,
      bowlingTeamId: context.innings.bowlingTeamId,
      score: context.state.score,
      wickets: context.state.wickets,
      legalBalls: context.state.legalBalls,
      countedBalls: context.state.countedBalls,
      oversText: context.state.oversText,
      strikerId: context.state.strikerId ?? "",
      nonStrikerId: context.state.nonStrikerId ?? "",
      status: "LIVE",
      isInningsComplete: false,
      freeHitPending: context.state.freeHitPending,
      awaitingNewBatter: context.state.awaitingNewBatter,
      vacantEnd:
        context.state.vacantEnd === "striker" ||
        context.state.vacantEnd === "nonStriker"
          ? context.state.vacantEnd
          : null,
      bowlerBalls,
      previousOverBowlerId:
        typeof snapshotObj.previousOverBowlerId === "string"
          ? snapshotObj.previousOverBowlerId
          : null,
      awaitingNewBowler: Boolean(snapshotObj.awaitingNewBowler),
      dismissedBatterIds: Array.isArray(snapshotObj.dismissedBatterIds)
        ? (snapshotObj.dismissedBatterIds as string[])
        : [],
      retiredHurtBatterIds: Array.isArray(snapshotObj.retiredHurtBatterIds)
        ? (snapshotObj.retiredHurtBatterIds as string[])
        : [],
      lastOver: Array.isArray(snapshotObj.lastOver)
        ? (snapshotObj.lastOver as string[])
        : [],
    };

    if (context.state.bowlerId) state.bowlerId = context.state.bowlerId;
    if (context.state.target !== null) state.target = context.state.target;
    if (context.state.requiredRuns !== null) {
      state.requiredRuns = context.state.requiredRuns;
    }
    if (context.state.ballsRemaining !== null) {
      state.ballsRemaining = context.state.ballsRemaining;
    }

    return state;
  }

  private ballEventCreateData(input: {
    matchId: string;
    inningsId: string;
    sequenceNumber: number;
    deliveryOrder: number;
    stateBefore: MatchState;
    normalizedEvent: BallEvent & { isLegalBall: boolean };
    rawInput: unknown;
    createdById: string;
    rules: RuleProfile;
  }): Prisma.BallEventUncheckedCreateInput {
    const position = calculateBallPosition({
      legalBallsBefore: input.stateBefore.legalBalls,
      isLegalBall: input.normalizedEvent.isLegalBall,
      rules: input.rules,
    });

    return {
      matchId: input.matchId,
      inningsId: input.inningsId,
      sequenceNumber: input.sequenceNumber,
      deliveryOrder: input.deliveryOrder,
      overNumber: position.overNumber,
      ballInOver: position.ballInOver,
      legalBallNumber: position.legalBallNumber,
      strikerId: input.normalizedEvent.strikerId,
      nonStrikerId: input.normalizedEvent.nonStrikerId,
      bowlerId: input.normalizedEvent.bowlerId,
      runsBatter: input.normalizedEvent.runsBatter,
      extrasType: input.normalizedEvent.extrasType,
      extrasRuns: input.normalizedEvent.extrasRuns,
      associatedExtrasType: input.normalizedEvent.associatedExtrasType ?? null,
      associatedExtrasRuns: input.normalizedEvent.associatedExtrasRuns ?? 0,
      newBatterId: input.normalizedEvent.newBatterId ?? null,
      isLegalBall: input.normalizedEvent.isLegalBall,
      wicketType: input.normalizedEvent.wicket?.type ?? null,
      outPlayerId: input.normalizedEvent.wicket?.outPlayerId ?? null,
      fielderId: input.normalizedEvent.wicket?.fielderId ?? null,
      rawInput: input.rawInput as Prisma.InputJsonValue,
      createdById: input.createdById,
    };
  }

  private async nextSequenceNumber(
    client: Prisma.TransactionClient | PrismaService,
    inningsId: string,
  ): Promise<number> {
    const last = await client.ballEvent.findFirst({
      where: { inningsId },
      orderBy: { sequenceNumber: "desc" },
      select: { sequenceNumber: true },
    });
    return (last?.sequenceNumber ?? 0) + 1;
  }

  private async rebuildAfterChange(
    matchId: string,
    inningsId: string,
    correction: {
      type: CorrectionType;
      targetEventId?: string;
      reason?: string;
      createdById: string;
      voidEventId?: string;
    },
    txClient?: Prisma.TransactionClient,
  ) {
    const db = txClient ?? this.prisma;
    const context = await this.activeContext(matchId, inningsId, db, true);
    const rules = resolveMatchRules(context.match);
    const rawEvents = await db.ballEvent.findMany({
      where: { matchId, inningsId },
      orderBy: { sequenceNumber: "asc" },
    });

    const ordered = sortBallEvents(rawEvents);
    const coreEvents = ordered.map((event) =>
      correction.voidEventId === event.id
        ? { ...dbEventToCore(event), isVoided: true }
        : dbEventToCore(event),
    );
    const activeCoreEvents = coreEvents.filter((e) => !e.isVoided);
    const firstEvent = activeCoreEvents[0];

    const swaps = db.correctionEvent?.findMany
      ? await db.correctionEvent.findMany({
          where: { matchId, inningsId, type: CorrectionType.SWAP_STRIKE },
          orderBy: { createdAt: "asc" },
        })
      : [];

    const swapAfterOrder = new Map<
      number,
      { strikerId: string; nonStrikerId: string }
    >();
    for (const s of swaps) {
      const afterObj =
        s.after && typeof s.after === "object" && !Array.isArray(s.after)
          ? (s.after as Record<string, unknown>)
          : null;
      if (afterObj && typeof afterObj.afterOrder === "number") {
        swapAfterOrder.set(afterObj.afterOrder, {
          strikerId:
            typeof afterObj.strikerId === "string" ? afterObj.strikerId : "",
          nonStrikerId:
            typeof afterObj.nonStrikerId === "string"
              ? afterObj.nonStrikerId
              : "",
        });
      }
    }

    let state = this.cleanInningsBaseline(
      context.innings,
      firstEvent?.strikerId ?? context.state.strikerId ?? "",
      firstEvent?.nonStrikerId ?? context.state.nonStrikerId ?? "",
    );

    const zeroSwap = swapAfterOrder.get(0);
    if (zeroSwap && zeroSwap.strikerId && zeroSwap.nonStrikerId) {
      state = {
        ...state,
        strikerId: zeroSwap.strikerId,
        nonStrikerId: zeroSwap.nonStrikerId,
      };
    }

    try {
      const replayed = recalculateFromEvents({
        initialState: state,
        events: activeCoreEvents,
        rules,
        ...(context.battingSquadIds
          ? { battingSquadIds: context.battingSquadIds }
          : {}),
      });
      state = replayed.state;

      // Reapply latest manual swap if it occurred after the last remaining active delivery
      const lastActiveOrder = ordered
        .filter((e) => !e.isVoided && e.id !== correction.voidEventId)
        .reduce(
          (max, e) => Math.max(max, e.deliveryOrder ?? e.sequenceNumber),
          0,
        );
      const trailingSwap = swapAfterOrder.get(lastActiveOrder);
      if (trailingSwap && trailingSwap.strikerId && trailingSwap.nonStrikerId) {
        state = {
          ...state,
          strikerId: trailingSwap.strikerId,
          nonStrikerId: trailingSwap.nonStrikerId,
        };
      }
    } catch (error) {
      throw new ConflictException(
        error instanceof Error
          ? error.message
          : "Correction requires reconciliation",
      );
    }

    const performUpdates = async (client: Prisma.TransactionClient) => {
      let correctionId: string | undefined;
      if (correction.type !== CorrectionType.REBUILD_STATE) {
        const correctionEvent = await client.correctionEvent.create({
          data: {
            matchId,
            inningsId,
            type: correction.type,
            createdById: correction.createdById,
            ...(correction.targetEventId
              ? { targetEventId: correction.targetEventId }
              : {}),
            ...(correction.reason ? { reason: correction.reason } : {}),
          },
        });
        correctionId = correctionEvent.id;
      }

      if (correction.voidEventId) {
        await client.ballEvent.update({
          where: { id: correction.voidEventId },
          data: {
            isVoided: true,
            ...(correctionId ? { voidedByEventId: correctionId } : {}),
          },
        });
      }

      await this.persistState(
        client,
        matchId,
        inningsId,
        state,
        true,
        context.innings.inningsNumber,
        context.state.snapshot,
      );
      await client.auditLog.create({
        data: {
          actorUserId: correction.createdById,
          action: correction.type,
          entityType: "CorrectionEvent",
          entityId: correction.targetEventId ?? matchId,
          matchId,
          after: stateSnapshotJson(state),
        },
      });
    };

    if (txClient) {
      await performUpdates(txClient);
    } else {
      await this.prisma.$transaction(performUpdates);
    }

    return { matchState: state };
  }

  private async persistState(
    client: Prisma.TransactionClient,
    matchId: string,
    inningsId: string,
    state: MatchState,
    reopenToLive = false,
    inningsNumber?: number,
    existingSnapshot?: Prisma.JsonValue,
  ): Promise<void> {
    const resolvedInningsNumber = inningsNumber ?? state.inningsNumber;
    const isMatchComplete =
      state.isInningsComplete && resolvedInningsNumber >= 2;
    const completedMatchStatus = isMatchComplete
      ? MatchStatus.COMPLETED
      : MatchStatus.INNINGS_BREAK;
    let resultMessage: string | null = null;
    if (isMatchComplete) {
      const matchForResult = client.match?.findUnique
        ? await client.match.findUnique({
            where: { id: matchId },
            select: {
              id: true,
              teamAId: true,
              teamBId: true,
              overs: true,
              rulesProfile: true,
              teamA: { select: { name: true } },
              teamB: { select: { name: true } },
              innings: {
                orderBy: { inningsNumber: "asc" },
                select: {
                  id: true,
                  inningsNumber: true,
                  battingTeamId: true,
                },
              },
              players: { select: { teamId: true } },
            },
          })
        : null;
      const canComputeResult =
        Boolean(matchForResult?.teamA?.name) &&
        Boolean(matchForResult?.teamB?.name) &&
        Array.isArray(matchForResult?.innings) &&
        typeof client.ballEvent?.findMany === "function";
      resultMessage =
        canComputeResult && matchForResult
          ? await computeMatchResultMessage(matchForResult, client)
          : "Match completed";
    }

    const baseSnapshot = stateSnapshotJson(state) as Record<string, unknown>;
    const prevSnapshot =
      existingSnapshot &&
      typeof existingSnapshot === "object" &&
      !Array.isArray(existingSnapshot)
        ? (existingSnapshot as Record<string, unknown>)
        : {};
    const timingFields: Record<string, unknown> = {
      ...(typeof prevSnapshot.matchStartedAt === "string"
        ? { matchStartedAt: prevSnapshot.matchStartedAt }
        : {}),
      ...(typeof prevSnapshot.inningsStartedAt === "string"
        ? { inningsStartedAt: prevSnapshot.inningsStartedAt }
        : {}),
      ...(typeof prevSnapshot.pausedAt === "string" ||
      prevSnapshot.pausedAt === null
        ? { pausedAt: prevSnapshot.pausedAt }
        : {}),
      ...(typeof prevSnapshot.accumulatedPauseMs === "number"
        ? { accumulatedPauseMs: prevSnapshot.accumulatedPauseMs }
        : {}),
    };
    const mergedSnapshot = { ...baseSnapshot, ...timingFields };
    const snapshotWithResult: Prisma.InputJsonValue = isMatchComplete
      ? {
          ...mergedSnapshot,
          resultMessage,
          completedAt: new Date().toISOString(),
        }
      : (mergedSnapshot as Prisma.InputJsonValue);

    await client.matchState.update({
      where: { matchId },
      data: {
        inningsId,
        score: state.score,
        wickets: state.wickets,
        legalBalls: state.legalBalls,
        countedBalls: state.countedBalls,
        oversText: state.oversText,
        strikerId: state.strikerId,
        nonStrikerId: state.nonStrikerId,
        target: state.target ?? null,
        requiredRuns: state.requiredRuns ?? null,
        ballsRemaining: state.ballsRemaining ?? null,
        freeHitPending: state.freeHitPending,
        awaitingNewBatter: state.awaitingNewBatter,
        vacantEnd: state.vacantEnd,
        status: state.isInningsComplete
          ? completedMatchStatus
          : MatchStatus.LIVE,
        snapshot: snapshotWithResult,
        ...(state.battingTeamId ? { battingTeamId: state.battingTeamId } : {}),
        ...(state.bowlingTeamId ? { bowlingTeamId: state.bowlingTeamId } : {}),
        ...(state.bowlerId ? { bowlerId: state.bowlerId } : {}),
      },
    });

    if (state.isInningsComplete) {
      await client.innings.update({
        where: { id: inningsId },
        data: { status: "COMPLETED", endedAt: new Date() },
      });
      await client.match.update({
        where: { id: matchId },
        data: {
          status: completedMatchStatus,
          ...(isMatchComplete && resultMessage ? { resultMessage } : {}),
        },
      });
    } else if (reopenToLive) {
      await client.innings.update({
        where: { id: inningsId },
        data: { status: "LIVE", endedAt: null },
      });
      await client.match.update({
        where: { id: matchId },
        data: { status: MatchStatus.LIVE, resultMessage: null },
      });
    }
  }

  private async safeSyncMatchStats(
    matchId: string,
    actorUserId: string,
    isMatchCompleted: boolean,
  ): Promise<void> {
    if (!this.statsService) return;
    try {
      if (isMatchCompleted) {
        await this.statsService.finalizeMatchStats(matchId, actorUserId);
      } else {
        await this.statsService.invalidateMatchStats(matchId);
      }
    } catch {
      // Stats projection errors must never fail an already-committed scoring mutation.
    }
  }

  private async safePublishOutbox(matchId: string): Promise<void> {
    try {
      await this.liveScoreService.publishOutbox(matchId);
    } catch {
      // Broadcast errors must never fail an already-committed scoring command.
    }
  }

  private async safeEmitMatchUpdate(
    matchId: string,
    topic:
      | "match:score-updated"
      | "match:wicket"
      | "match:innings-ended"
      | "match:completed"
      | "match:correction-made",
  ): Promise<void> {
    try {
      await this.liveScoreService.emitMatchUpdate(matchId, topic);
    } catch {
      // Broadcast errors must never fail an already-committed correction.
    }
  }

  private dtoJson(dto: ScoreBallDto): Prisma.InputJsonObject {
    const maybeCorrection = dto as ScoreBallDto & {
      targetEventId?: string;
      reason?: string;
    };

    return {
      inningsId: dto.inningsId,
      strikerId: dto.strikerId,
      nonStrikerId: dto.nonStrikerId,
      bowlerId: dto.bowlerId,
      runsBatter: dto.runsBatter,
      extrasType: dto.extrasType ?? null,
      extrasRuns: dto.extrasRuns,
      associatedExtrasType: dto.associatedExtrasType ?? null,
      associatedExtrasRuns: dto.associatedExtrasRuns ?? 0,
      newBatterId: dto.newBatterId ?? null,
      wicket: dto.wicket
        ? {
            type: dto.wicket.type,
            outPlayerId: dto.wicket.outPlayerId,
            ...(dto.wicket.fielderId
              ? { fielderId: dto.wicket.fielderId }
              : {}),
          }
        : null,
      ...(maybeCorrection.targetEventId
        ? { targetEventId: maybeCorrection.targetEventId }
        : {}),
      ...(maybeCorrection.reason ? { reason: maybeCorrection.reason } : {}),
    };
  }
}
