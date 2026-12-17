import {
  formatOvers,
  isEndOfOver,
  maxLegalBalls,
} from "./calculators/over.calculator.js";
import { calculateTeamRuns } from "./calculators/team-score.calculator.js";
import { calculateNextBatters } from "./calculators/strike-rotation.calculator.js";
import { validateBallEvent } from "./validators/ball-event.validator.js";
import type {
  ApplyBallEventInput,
  ApplyBallEventResult,
  BallEvent,
  BowlerFigures,
  CorrectionConflict,
  ExtrasSummary,
  MatchState,
  PlayerMatchStats,
  PlayerMatchStatsInput,
  PreviewCorrectionInput,
  PreviewCorrectionResult,
  RecalculateInput,
  RecalculateResult,
  RuleProfile,
  Scorecard,
  ScorecardInput,
  WicketType,
} from "./types.js";

const bowlerCreditedWickets: ReadonlySet<WicketType> = new Set([
  "BOWLED",
  "CAUGHT",
  "LBW",
  "STUMPED",
  "HIT_WICKET",
]);

export function emptyMatchState(
  overrides: Partial<MatchState> = {},
): MatchState {
  return {
    inningsNumber: 1,
    score: 0,
    wickets: 0,
    legalBalls: 0,
    countedBalls: 0,
    oversText: "0.0",
    strikerId: "",
    nonStrikerId: "",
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
    ...overrides,
  };
}

export function applyBallEvent(
  input: ApplyBallEventInput,
): ApplyBallEventResult {
  const validation = validateBallEvent({
    event: input.event,
    rules: input.rules,
    currentState: input.currentState,
    battingSquadIds: input.battingSquadIds,
    bowlingSquadIds: input.bowlingSquadIds,
  });
  if (
    input.currentState.isInningsComplete ||
    input.currentState.status === "COMPLETED"
  ) {
    validation.errors.push("innings is already complete");
    validation.valid = false;
  }

  if (!validation.valid) {
    return {
      nextState: input.currentState,
      normalizedEvent: normalizeEvent(input.event, input.rules),
      displayEvent: "INVALID",
      validationErrors: validation.errors,
    };
  }

  const normalizedEvent = normalizeEvent(input.event, input.rules);
  const wonBeforeStumpingOnWide =
    input.currentState.target !== undefined &&
    normalizedEvent.extrasType === "WIDE" &&
    input.currentState.score + 1 >= input.currentState.target &&
    normalizedEvent.wicket?.type === "STUMPED";
  const effectiveEvent = wonBeforeStumpingOnWide
    ? { ...normalizedEvent, wicket: null, extrasRuns: 1 }
    : normalizedEvent;
  const eventRuns = calculateTeamRuns(effectiveEvent);
  const nextLegalBalls =
    input.currentState.legalBalls + (effectiveEvent.isLegalBall ? 1 : 0);
  const nextCountedBalls =
    input.currentState.countedBalls + (effectiveEvent.isLegalBall ? 1 : 0);
  const lostWicket =
    Boolean(effectiveEvent.wicket) &&
    effectiveEvent.wicket?.type !== "RETIRED_HURT";
  const nextWickets = input.currentState.wickets + (lostWicket ? 1 : 0);
  const score = input.currentState.score + eventRuns;
  const withReplacement = applyBatterReplacement(
    input.currentState,
    effectiveEvent,
  );
  const attributedEvent =
    !effectiveEvent.wicket && effectiveEvent.newBatterId
      ? {
          ...effectiveEvent,
          strikerId: withReplacement.strikerId,
          nonStrikerId: withReplacement.nonStrikerId,
        }
      : effectiveEvent;
  const batters = calculateNextBatters({
    strikerId: withReplacement.strikerId,
    nonStrikerId: withReplacement.nonStrikerId,
    event: attributedEvent,
    nextLegalBalls,
    rules: input.rules,
  });
  const isAllOut =
    nextWickets >= wicketsToEndInnings(input.rules, input.battingSquadIds);
  const ballsRemaining = Math.max(
    0,
    maxLegalBalls(input.rules) - nextLegalBalls,
  );
  const targetReached =
    input.currentState.target !== undefined &&
    score >= input.currentState.target;
  const isInningsComplete =
    nextLegalBalls >= maxLegalBalls(input.rules) ||
    nextCountedBalls >= maxLegalBalls(input.rules) ||
    isAllOut ||
    targetReached;
  const requiredRuns =
    input.currentState.target === undefined
      ? undefined
      : Math.max(0, input.currentState.target - score);
  const displayEvent = formatDisplayEvent(normalizedEvent);
  const freeHitPending = nextFreeHitPending(
    input.currentState.freeHitPending,
    normalizedEvent,
    input.rules,
  );
  const needsReplacement =
    Boolean(normalizedEvent.wicket) && !isInningsComplete && !isAllOut;
  const vacantEnd = needsReplacement
    ? normalizedEvent.wicket?.outPlayerId === batters.strikerId
      ? ("striker" as const)
      : ("nonStriker" as const)
    : null;
  const bowlerBalls = { ...input.currentState.bowlerBalls };
  if (normalizedEvent.isLegalBall) {
    bowlerBalls[normalizedEvent.bowlerId] =
      (bowlerBalls[normalizedEvent.bowlerId] ?? 0) + 1;
  }

  const dismissedBatterIds = [...(input.currentState.dismissedBatterIds ?? [])];
  let retiredHurtBatterIds = [
    ...(input.currentState.retiredHurtBatterIds ?? []),
  ];
  if (normalizedEvent.newBatterId) {
    retiredHurtBatterIds = retiredHurtBatterIds.filter(
      (id) => id !== normalizedEvent.newBatterId,
    );
  }
  if (normalizedEvent.wicket) {
    if (normalizedEvent.wicket.type === "RETIRED_HURT") {
      if (!retiredHurtBatterIds.includes(normalizedEvent.wicket.outPlayerId)) {
        retiredHurtBatterIds.push(normalizedEvent.wicket.outPlayerId);
      }
    } else if (
      !dismissedBatterIds.includes(normalizedEvent.wicket.outPlayerId)
    ) {
      dismissedBatterIds.push(normalizedEvent.wicket.outPlayerId);
    }
  }

  const overCompleted =
    normalizedEvent.isLegalBall &&
    isEndOfOver(nextLegalBalls, input.rules) &&
    !isInningsComplete;

  const nextState: MatchState = {
    ...input.currentState,
    score,
    wickets: nextWickets,
    legalBalls: nextLegalBalls,
    countedBalls: nextCountedBalls,
    oversText: formatOvers(nextLegalBalls, input.rules),
    strikerId: batters.strikerId,
    nonStrikerId: batters.nonStrikerId,
    bowlerId: normalizedEvent.bowlerId,
    ballsRemaining,
    freeHitPending,
    awaitingNewBatter: needsReplacement && !normalizedEvent.newBatterId,
    vacantEnd:
      needsReplacement && !normalizedEvent.newBatterId ? vacantEnd : null,
    bowlerBalls,
    previousOverBowlerId: overCompleted
      ? normalizedEvent.bowlerId
      : (input.currentState.previousOverBowlerId ?? null),
    awaitingNewBowler: overCompleted,
    dismissedBatterIds,
    retiredHurtBatterIds,
    status: isInningsComplete ? "COMPLETED" : input.currentState.status,
    isInningsComplete,
    lastOver: updateLastOver(
      input.currentState.lastOver,
      displayEvent,
      input.currentState.legalBalls,
      Boolean(input.currentState.awaitingNewBowler),
      input.rules,
    ),
  };

  if (requiredRuns !== undefined) {
    nextState.requiredRuns = requiredRuns;
  }

  return {
    nextState,
    normalizedEvent: attributedEvent,
    displayEvent,
    validationErrors: [],
  };
}

export function recalculateFromEvents(
  input: RecalculateInput,
): RecalculateResult {
  const normalizedEvents: Array<BallEvent & { isLegalBall: boolean }> = [];
  let state = {
    ...input.initialState,
    countedBalls: input.initialState.countedBalls ?? 0,
    freeHitPending: input.initialState.freeHitPending ?? false,
    awaitingNewBatter: input.initialState.awaitingNewBatter ?? false,
    vacantEnd: input.initialState.vacantEnd ?? null,
    bowlerBalls: { ...(input.initialState.bowlerBalls ?? {}) },
    lastOver: [...input.initialState.lastOver],
  };

  for (const event of input.events) {
    if (event.isVoided) continue;
    const result = applyBallEvent({
      currentState: state,
      event,
      rules: input.rules,
      ...(input.battingSquadIds
        ? { battingSquadIds: input.battingSquadIds }
        : {}),
    });
    if (result.validationErrors.length > 0) {
      throw new Error(
        `Replay failed at event ${event.id ?? event.sequenceNumber ?? normalizedEvents.length + 1}: ${result.validationErrors.join("; ")}`,
      );
    }
    state = result.nextState;
    normalizedEvents.push(result.normalizedEvent);
  }

  return { state, events: normalizedEvents };
}

export function previewCorrectionReplay(
  input: PreviewCorrectionInput,
): PreviewCorrectionResult {
  const resolutionMode = input.resolutionMode ?? "STRICT";
  const conflicts: CorrectionConflict[] = [];
  const resolvedEvents: Array<BallEvent & { isLegalBall: boolean }> = [];
  let state: MatchState = {
    ...input.initialState,
    countedBalls: input.initialState.countedBalls ?? 0,
    freeHitPending: input.initialState.freeHitPending ?? false,
    awaitingNewBatter: input.initialState.awaitingNewBatter ?? false,
    vacantEnd: input.initialState.vacantEnd ?? null,
    bowlerBalls: { ...(input.initialState.bowlerBalls ?? {}) },
    lastOver: [...input.initialState.lastOver],
  };

  for (const rawEvent of input.events) {
    if (rawEvent.isVoided) continue;
    const seq = rawEvent.sequenceNumber ?? resolvedEvents.length + 1;
    let event = { ...rawEvent };

    if (seq > input.targetSequenceNumber) {
      if (state.isInningsComplete || state.status === "COMPLETED") {
        conflicts.push({
          sequenceNumber: seq,
          eventId: event.id,
          kind: "INNINGS_ALREADY_COMPLETE",
          expectedStrikerId: state.strikerId,
          expectedNonStrikerId: state.nonStrikerId,
          recordedStrikerId: event.strikerId,
          recordedNonStrikerId: event.nonStrikerId,
          message: `Innings already completed before event #${seq}`,
        });
        continue;
      }

      const samePairSwapped =
        state.strikerId === event.nonStrikerId &&
        state.nonStrikerId === event.strikerId;
      const exactMatch =
        state.strikerId === event.strikerId &&
        state.nonStrikerId === event.nonStrikerId;

      if (!exactMatch) {
        if (samePairSwapped) {
          conflicts.push({
            sequenceNumber: seq,
            eventId: event.id,
            kind: "STRIKE_MISMATCH",
            expectedStrikerId: state.strikerId,
            expectedNonStrikerId: state.nonStrikerId,
            recordedStrikerId: event.strikerId,
            recordedNonStrikerId: event.nonStrikerId,
            message: `Strike changed at event #${seq}: expected ${state.strikerId} on strike, recorded ${event.strikerId}`,
          });
          if (resolutionMode === "REALIGN_STRIKE") {
            event = {
              ...event,
              strikerId: state.strikerId,
              nonStrikerId: state.nonStrikerId,
            };
          }
        } else {
          conflicts.push({
            sequenceNumber: seq,
            eventId: event.id,
            kind: "BATTER_NOT_AT_CREASE",
            expectedStrikerId: state.strikerId,
            expectedNonStrikerId: state.nonStrikerId,
            recordedStrikerId: event.strikerId,
            recordedNonStrikerId: event.nonStrikerId,
            message: `Crease mismatch at event #${seq}: expected (${state.strikerId}, ${state.nonStrikerId}), recorded (${event.strikerId}, ${event.nonStrikerId})`,
          });
          continue;
        }
      }
    }

    const result = applyBallEvent({
      currentState: state,
      event,
      rules: input.rules,
      ...(input.battingSquadIds
        ? { battingSquadIds: input.battingSquadIds }
        : {}),
    });
    if (result.validationErrors.length > 0) {
      conflicts.push({
        sequenceNumber: seq,
        eventId: event.id,
        kind: "VALIDATION_ERROR",
        expectedStrikerId: state.strikerId,
        expectedNonStrikerId: state.nonStrikerId,
        recordedStrikerId: event.strikerId,
        recordedNonStrikerId: event.nonStrikerId,
        message: result.validationErrors.join("; "),
      });
      continue;
    }
    state = result.nextState;
    resolvedEvents.push(result.normalizedEvent);
  }

  return {
    hasConflicts: conflicts.length > 0,
    conflicts,
    state,
    resolvedEvents,
  };
}

export function generateScorecard(input: ScorecardInput): Scorecard {
  const normalizedEvents = input.events
    .filter((event) => !event.isVoided)
    .map((event) => normalizeEvent(event, input.rules));
  const batters = new Map<string, Scorecard["batters"][number]>();
  const bowlers = new Map<string, BowlerFigures>();
  const extras: ExtrasSummary = {
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    total: 0,
  };
  const fallOfWickets: Scorecard["fallOfWickets"] = [];
  let total = 0;
  let wickets = 0;
  let legalBalls = 0;

  const firstActive = normalizedEvents[0];
  if (firstActive) {
    getBatter(batters, firstActive.strikerId);
    getBatter(batters, firstActive.nonStrikerId);
  }

  for (const event of normalizedEvents) {
    total += calculateTeamRuns(event);
    legalBalls += event.isLegalBall ? 1 : 0;
    const batter = getBatter(batters, event.strikerId);
    batter.runs += event.runsBatter;
    batter.balls += eventCountsForBatter(event) ? 1 : 0;
    batter.fours +=
      event.runsBatter === 4 && event.isBoundary !== false ? 1 : 0;
    batter.sixes +=
      event.runsBatter === 6 && event.isBoundary !== false ? 1 : 0;
    batter.strikeRate = rate(batter.runs, batter.balls);

    const bowler = getBowler(bowlers, event.bowlerId);
    bowler.balls += event.isLegalBall ? 1 : 0;
    bowler.runs += bowlerRuns(event);
    bowler.wides += event.extrasType === "WIDE" ? event.extrasRuns : 0;
    bowler.noBalls += event.extrasType === "NO_BALL" ? event.extrasRuns : 0;
    bowler.wickets +=
      event.wicket && bowlerCreditedWickets.has(event.wicket.type) ? 1 : 0;
    bowler.overs = formatOvers(bowler.balls, input.rules);
    bowler.economy = economy(bowler.runs, bowler.balls, input.rules);

    applyExtras(extras, event);

    if (event.wicket) {
      if (event.wicket.type !== "RETIRED_HURT") wickets += 1;
      const outBatter = getBatter(batters, event.wicket.outPlayerId);
      outBatter.out = event.wicket.type !== "RETIRED_HURT";
      outBatter.dismissalType = event.wicket.type;
      if (event.wicket.type !== "RETIRED_HURT")
        fallOfWickets.push({
          score: total,
          wicket: wickets,
          playerId: event.wicket.outPlayerId,
        });
    }
  }

  return {
    total,
    wickets,
    legalBalls,
    countedBalls: legalBalls,
    overs: formatOvers(legalBalls, input.rules),
    batters: [...batters.values()],
    bowlers: [...bowlers.values()],
    extras,
    fallOfWickets,
  };
}

export function calculatePlayerMatchStats(
  input: PlayerMatchStatsInput,
): PlayerMatchStats[] {
  const scorecard = generateScorecard(input);
  const players = new Map<string, PlayerMatchStats>();

  for (const batter of scorecard.batters) {
    const stats = getPlayerStats(players, batter.playerId);
    stats.batting = {
      runs: batter.runs,
      balls: batter.balls,
      fours: batter.fours,
      sixes: batter.sixes,
      strikeRate: batter.strikeRate,
      out: batter.out,
      dismissalType: batter.dismissalType,
    };
  }

  for (const bowler of scorecard.bowlers) {
    const stats = getPlayerStats(players, bowler.playerId);
    stats.bowling = {
      balls: bowler.balls,
      overs: bowler.overs,
      runsConceded: bowler.runs,
      wickets: bowler.wickets,
      economy: bowler.economy,
      wides: bowler.wides,
      noBalls: bowler.noBalls,
    };
  }

  for (const event of input.events.filter((item) => !item.isVoided)) {
    if (!event.wicket?.fielderId) continue;
    const stats = getPlayerStats(players, event.wicket.fielderId);
    if (event.wicket.type === "CAUGHT") stats.fielding.catches += 1;
    if (event.wicket.type === "RUN_OUT") stats.fielding.runOuts += 1;
    if (event.wicket.type === "STUMPED") stats.fielding.stumpings += 1;
  }

  return [...players.values()];
}

function applyBatterReplacement(
  state: MatchState,
  event: BallEvent,
): { strikerId: string; nonStrikerId: string } {
  let strikerId = state.strikerId;
  let nonStrikerId = state.nonStrikerId;
  if (!event.newBatterId) {
    return { strikerId, nonStrikerId };
  }
  if (event.wicket) {
    if (event.wicket.outPlayerId === strikerId) strikerId = event.newBatterId;
    else if (event.wicket.outPlayerId === nonStrikerId) {
      nonStrikerId = event.newBatterId;
    }
    return { strikerId, nonStrikerId };
  }
  if (state.vacantEnd === "striker") strikerId = event.newBatterId;
  else if (state.vacantEnd === "nonStriker") nonStrikerId = event.newBatterId;
  return { strikerId, nonStrikerId };
}

function normalizeEvent(
  event: BallEvent,
  rules: RuleProfile,
): BallEvent & { isLegalBall: boolean } {
  const isLegalBall =
    event.extrasType === "WIDE"
      ? rules.wideCountsAsLegalBall
      : event.extrasType === "NO_BALL"
        ? rules.noBallCountsAsLegalBall
        : true;

  return {
    ...event,
    associatedExtrasType: event.associatedExtrasType ?? null,
    associatedExtrasRuns: event.associatedExtrasRuns ?? 0,
    isLegalBall,
  };
}

function nextFreeHitPending(
  previous: boolean,
  event: BallEvent & { isLegalBall: boolean },
  rules: RuleProfile,
): boolean {
  if (!rules.freeHitEnabled) {
    return false;
  }
  if (event.extrasType === "NO_BALL") {
    return true;
  }
  if (event.extrasType === "WIDE" && previous) {
    return true;
  }
  if (event.isLegalBall) {
    return false;
  }
  return previous;
}

function formatDisplayEvent(event: BallEvent): string {
  let base = "";
  if (event.extrasType === "WIDE") base = `${event.extrasRuns}wd`;
  else if (event.extrasType === "NO_BALL") {
    const associated = event.associatedExtrasRuns ?? 0;
    if (associated > 0 && event.associatedExtrasType === "BYE") {
      base = `${event.extrasRuns}nb+${associated}b`;
    } else if (associated > 0 && event.associatedExtrasType === "LEG_BYE") {
      base = `${event.extrasRuns}nb+${associated}lb`;
    } else {
      base =
        event.runsBatter > 0
          ? `${event.runsBatter}+${event.extrasRuns}nb`
          : `${event.extrasRuns}nb`;
    }
  } else if (event.extrasType === "BYE") base = `${event.extrasRuns}b`;
  else if (event.extrasType === "LEG_BYE") base = `${event.extrasRuns}lb`;
  else base = String(event.runsBatter);

  if (event.wicket) {
    return base === "0" ? "W" : `${base}+W`;
  }
  return base;
}

function updateLastOver(
  current: string[],
  displayEvent: string,
  legalBallsBefore: number,
  awaitingNewBowler: boolean,
  rules: RuleProfile,
): string[] {
  if (
    awaitingNewBowler ||
    (legalBallsBefore > 0 &&
      legalBallsBefore % rules.ballsPerOver === 0 &&
      current.length > 0)
  ) {
    return [displayEvent];
  }
  return [...current, displayEvent];
}

function effectivePlayersPerSide(
  rules: RuleProfile,
  battingSquadIds?: string[],
): number {
  if (!battingSquadIds || battingSquadIds.length === 0) {
    return rules.playersPerSide;
  }
  return Math.min(rules.playersPerSide, battingSquadIds.length);
}

function wicketsToEndInnings(
  rules: RuleProfile,
  battingSquadIds?: string[],
): number {
  const sideSize = effectivePlayersPerSide(rules, battingSquadIds);
  return rules.lastManBatting ? sideSize : Math.max(1, sideSize - 1);
}

function eventCountsForBatter(event: BallEvent): boolean {
  // Received no-balls count as faced under the Phase 1 convention.
  if (event.extrasType === "NO_BALL") return true;
  return event.isLegalBall === true && event.extrasType !== "WIDE";
}

function getBatter(
  batters: Map<string, Scorecard["batters"][number]>,
  playerId: string,
): Scorecard["batters"][number] {
  const existing = batters.get(playerId);
  if (existing) return existing;
  const created: Scorecard["batters"][number] = {
    playerId,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    out: false,
    dismissalType: null,
    strikeRate: 0,
  };
  batters.set(playerId, created);
  return created;
}

function getBowler(
  bowlers: Map<string, BowlerFigures>,
  playerId: string,
): BowlerFigures {
  const existing = bowlers.get(playerId);
  if (existing) return existing;
  const created: BowlerFigures = {
    playerId,
    balls: 0,
    overs: "0.0",
    runs: 0,
    wickets: 0,
    wides: 0,
    noBalls: 0,
    economy: 0,
  };
  bowlers.set(playerId, created);
  return created;
}

function bowlerRuns(event: BallEvent): number {
  if (event.extrasType === "BYE" || event.extrasType === "LEG_BYE") return 0;
  if (event.extrasType === "NO_BALL") {
    // Bowler is debited the no-ball penalty plus bat runs; byes/leg-byes are not.
    return event.extrasRuns + event.runsBatter;
  }
  return calculateTeamRuns(event);
}

function applyExtras(extras: ExtrasSummary, event: BallEvent): void {
  if (!event.extrasType) return;
  extras.total += event.extrasRuns + (event.associatedExtrasRuns ?? 0);
  if (event.extrasType === "WIDE") extras.wides += event.extrasRuns;
  if (event.extrasType === "NO_BALL") extras.noBalls += event.extrasRuns;
  if (event.extrasType === "BYE") extras.byes += event.extrasRuns;
  if (event.extrasType === "LEG_BYE") extras.legByes += event.extrasRuns;
  if (event.associatedExtrasType === "BYE") {
    extras.byes += event.associatedExtrasRuns ?? 0;
  }
  if (event.associatedExtrasType === "LEG_BYE") {
    extras.legByes += event.associatedExtrasRuns ?? 0;
  }
}

function rate(runs: number, balls: number): number {
  return balls === 0 ? 0 : round((runs / balls) * 100);
}

function economy(runs: number, balls: number, rules: RuleProfile): number {
  return balls === 0 ? 0 : round(runs / (balls / rules.ballsPerOver));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function getPlayerStats(
  players: Map<string, PlayerMatchStats>,
  playerId: string,
): PlayerMatchStats {
  const existing = players.get(playerId);
  if (existing) return existing;
  const created: PlayerMatchStats = {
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
    fielding: {
      catches: 0,
      runOuts: 0,
      stumpings: 0,
    },
  };
  players.set(playerId, created);
  return created;
}
