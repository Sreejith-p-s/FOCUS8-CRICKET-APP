import type { RuleProfile } from "../types.js";

/**
 * Example FPL Phase 1 local-league preset:
 * 7 overs, 9 players per side, no substitutes, free-hit on no-ball.
 */
export const fplSevenOverRules: RuleProfile = {
  ballsPerOver: 6,
  maxOvers: 7,
  playersPerSide: 9,
  lastManBatting: false,
  allowRetiredOut: true,
  wideCountsAsLegalBall: false,
  noBallCountsAsLegalBall: false,
  superOverEnabled: false,
  freeHitEnabled: true,
  maxOversPerBowler: 2,
  allowConsecutiveOvers: false,
};
