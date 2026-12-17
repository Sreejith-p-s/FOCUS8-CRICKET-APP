import type { BallEvent as PrismaBallEvent, Prisma } from "@prisma/client";
import {
  calculateResult,
  formatMatchResultMessage,
  generateScorecard,
  type BallEvent,
  type MatchState,
  type RuleProfile,
} from "cricengine";
import type { ScoreBallDto } from "./dto/score-ball.dto";

export function dtoToCoreEvent(dto: ScoreBallDto): BallEvent {
  return {
    strikerId: dto.strikerId,
    nonStrikerId: dto.nonStrikerId,
    bowlerId: dto.bowlerId,
    runsBatter: dto.runsBatter,
    extrasType: dto.extrasType ?? null,
    extrasRuns: dto.extrasRuns,
    associatedExtrasType:
      dto.associatedExtrasType === "BYE" ||
      dto.associatedExtrasType === "LEG_BYE"
        ? dto.associatedExtrasType
        : null,
    associatedExtrasRuns: dto.associatedExtrasRuns ?? 0,
    ...(dto.newBatterId ? { newBatterId: dto.newBatterId } : {}),
    wicket: dto.wicket
      ? {
          type: dto.wicket.type,
          outPlayerId: dto.wicket.outPlayerId,
          ...(dto.wicket.fielderId ? { fielderId: dto.wicket.fielderId } : {}),
        }
      : null,
  };
}

export function dbEventToCore(event: PrismaBallEvent): BallEvent {
  return {
    id: event.id,
    matchId: event.matchId,
    inningsId: event.inningsId,
    sequenceNumber: event.sequenceNumber,
    strikerId: event.strikerId,
    nonStrikerId: event.nonStrikerId,
    bowlerId: event.bowlerId,
    runsBatter: event.runsBatter,
    extrasType: event.extrasType,
    extrasRuns: event.extrasRuns,
    associatedExtrasType:
      event.associatedExtrasType === "BYE" ||
      event.associatedExtrasType === "LEG_BYE"
        ? event.associatedExtrasType
        : null,
    associatedExtrasRuns: event.associatedExtrasRuns ?? 0,
    ...(event.newBatterId ? { newBatterId: event.newBatterId } : {}),
    isLegalBall: event.isLegalBall,
    wicket: event.wicketType
      ? {
          type: event.wicketType,
          outPlayerId: event.outPlayerId ?? "",
          ...(event.fielderId ? { fielderId: event.fielderId } : {}),
        }
      : null,
    createdById: event.createdById,
    createdAt: event.createdAt.toISOString(),
    isVoided: event.isVoided,
  };
}

export function stateSnapshotJson(state: MatchState): Prisma.InputJsonValue {
  return {
    inningsNumber: state.inningsNumber,
    battingTeamId: state.battingTeamId ?? null,
    bowlingTeamId: state.bowlingTeamId ?? null,
    score: state.score,
    wickets: state.wickets,
    legalBalls: state.legalBalls,
    countedBalls: state.countedBalls,
    oversText: state.oversText,
    strikerId: state.strikerId,
    nonStrikerId: state.nonStrikerId,
    bowlerId: state.bowlerId ?? null,
    target: state.target ?? null,
    requiredRuns: state.requiredRuns ?? null,
    ballsRemaining: state.ballsRemaining ?? null,
    freeHitPending: state.freeHitPending,
    awaitingNewBatter: state.awaitingNewBatter,
    vacantEnd: state.vacantEnd,
    bowlerBalls: state.bowlerBalls,
    previousOverBowlerId: state.previousOverBowlerId ?? null,
    awaitingNewBowler: Boolean(state.awaitingNewBowler),
    dismissedBatterIds: state.dismissedBatterIds ?? [],
    retiredHurtBatterIds: state.retiredHurtBatterIds ?? [],
    status: state.status,
    isInningsComplete: state.isInningsComplete,
    lastOver: state.lastOver,
  };
}

export function resolveMatchRules(match: {
  rulesProfile: Prisma.JsonValue;
  overs: number;
}): RuleProfile {
  return {
    ballsPerOver: 6,
    maxOvers: match.overs,
    playersPerSide: 11,
    lastManBatting: false,
    allowRetiredOut: true,
    wideCountsAsLegalBall: false,
    noBallCountsAsLegalBall: false,
    superOverEnabled: false,
    freeHitEnabled: true,
    maxOversPerBowler: null,
    allowConsecutiveOvers: false,
    ...(typeof match.rulesProfile === "object" && match.rulesProfile !== null
      ? match.rulesProfile
      : {}),
  };
}

export function sortBallEvents<
  T extends { sequenceNumber: number; deliveryOrder?: number | null },
>(events: T[]): T[] {
  return [...events].sort(
    (a, b) =>
      (a.deliveryOrder ?? a.sequenceNumber) -
        (b.deliveryOrder ?? b.sequenceNumber) ||
      a.sequenceNumber - b.sequenceNumber,
  );
}

export async function computeMatchResultMessage(
  match: {
    id: string;
    teamAId: string;
    teamBId: string;
    teamA: { name: string };
    teamB: { name: string };
    overs: number;
    rulesProfile: Prisma.JsonValue;
    innings: Array<{
      id: string;
      inningsNumber: number;
      battingTeamId: string;
    }>;
    players?: Array<{ teamId: string }> | undefined;
  },
  client: {
    ballEvent: {
      findMany: (args: {
        where: { matchId: string; isVoided: boolean };
        orderBy: Array<{ inningsId?: "asc"; sequenceNumber?: "asc" }>;
      }) => Promise<PrismaBallEvent[]>;
    };
  },
): Promise<string> {
  const first = match.innings.find((i) => i.inningsNumber === 1);
  const second = match.innings.find((i) => i.inningsNumber === 2);
  if (!first || !second) return "Match completed";

  const rules = resolveMatchRules(match);
  const events = await client.ballEvent.findMany({
    where: { matchId: match.id, isVoided: false },
    orderBy: [{ inningsId: "asc" }, { sequenceNumber: "asc" }],
  });
  const inn1Events = sortBallEvents(
    events.filter((e) => e.inningsId === first.id),
  ).map(dbEventToCore);
  const inn2Events = sortBallEvents(
    events.filter((e) => e.inningsId === second.id),
  ).map(dbEventToCore);

  const card1 = generateScorecard({ events: inn1Events, rules });
  const card2 = generateScorecard({ events: inn2Events, rules });
  const secondInningsSquadSize = match.players
    ? match.players.filter((p) => p.teamId === second.battingTeamId).length
    : undefined;

  const res = calculateResult({
    firstInnings: {
      battingTeamId: first.battingTeamId,
      score: card1.total,
      wickets: card1.wickets,
    },
    secondInnings: {
      battingTeamId: second.battingTeamId,
      score: card2.total,
      wickets: card2.wickets,
    },
    rules,
    ...(secondInningsSquadSize && secondInningsSquadSize > 0
      ? { secondInningsSquadSize }
      : {}),
  });

  return formatMatchResultMessage({
    result: res,
    teamAId: match.teamAId,
    teamAName: match.teamA.name,
    teamBId: match.teamBId,
    teamBName: match.teamB.name,
  });
}
