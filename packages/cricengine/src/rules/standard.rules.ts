import type { RuleProfile } from "../types.js";

export const standardRules: RuleProfile = {
  ballsPerOver: 6,
  maxOvers: 20,
  playersPerSide: 11,
  lastManBatting: false,
  allowRetiredOut: true,
  wideCountsAsLegalBall: false,
  noBallCountsAsLegalBall: false,
  superOverEnabled: false,
  freeHitEnabled: true,
  maxOversPerBowler: 4,
};
