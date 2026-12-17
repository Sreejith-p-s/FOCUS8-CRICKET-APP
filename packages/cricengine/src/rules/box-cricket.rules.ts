import { standardRules } from "./standard.rules.js";
import type { RuleProfile } from "../types.js";

export const boxCricketRules: RuleProfile = {
  ...standardRules,
  maxOvers: 6,
  playersPerSide: 6,
  freeHitEnabled: false,
  maxOversPerBowler: 2,
};
