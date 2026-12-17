import type { BallEvent, MatchState, RuleProfile } from "../types";
import { emptyMatchState } from "../engine";
import { standardRules } from "../rules/standard.rules";

export const rules: RuleProfile = {
  ...standardRules,
  maxOvers: 2,
  playersPerSide: 3,
  freeHitEnabled: true,
  maxOversPerBowler: null,
};

export function initialState(overrides: Partial<MatchState> = {}): MatchState {
  return emptyMatchState({
    strikerId: "p1",
    nonStrikerId: "p2",
    bowlerId: "p9",
    ...overrides,
  });
}

export function ball(overrides: Partial<BallEvent> = {}): BallEvent {
  return {
    strikerId: "p1",
    nonStrikerId: "p2",
    bowlerId: "p9",
    runsBatter: 0,
    extrasType: null,
    extrasRuns: 0,
    associatedExtrasType: null,
    associatedExtrasRuns: 0,
    wicket: null,
    ...overrides,
  };
}
