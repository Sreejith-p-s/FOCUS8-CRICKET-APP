import { standardRules } from "./standard.rules.js";
import type { RuleProfile } from "../types.js";

export const tennisBallRules: RuleProfile = {
  ...standardRules,
  maxOvers: 10,
  playersPerSide: 8,
  freeHitEnabled: true,
  maxOversPerBowler: 2,
};
