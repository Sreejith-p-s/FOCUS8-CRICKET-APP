import { emptyMatchState } from "./engine.js";
import type { MatchState, RuleProfile } from "./types.js";
import { maxLegalBalls } from "./calculators/over.calculator.js";

export function createChaseState(
  first: MatchState,
  rules: RuleProfile,
): MatchState & {
  target: number;
  requiredRuns: number;
  ballsRemaining: number;
} {
  if (!first.isInningsComplete || first.inningsNumber !== 1) {
    throw new Error(
      "The first innings must be completed before starting the chase",
    );
  }
  return emptyMatchState({
    inningsNumber: 2,
    ...(first.bowlingTeamId ? { battingTeamId: first.bowlingTeamId } : {}),
    ...(first.battingTeamId ? { bowlingTeamId: first.battingTeamId } : {}),
    target: first.score + 1,
    requiredRuns: first.score + 1,
    ballsRemaining: maxLegalBalls(rules),
    status: "LIVE",
  }) as MatchState & {
    target: number;
    requiredRuns: number;
    ballsRemaining: number;
  };
}

export function closeInningsState(state: MatchState): MatchState {
  return {
    ...state,
    awaitingNewBatter: false,
    vacantEnd: null,
    awaitingNewBowler: false,
    status: "COMPLETED",
    isInningsComplete: true,
  };
}
