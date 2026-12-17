import type { BallEvent, RuleProfile } from "../types";
import { isEndOfOver } from "./over.calculator.js";

export function completedRunningRuns(event: BallEvent): number {
  if (event.extrasType === "WIDE") {
    return Math.max(0, event.extrasRuns - 1);
  }
  if (event.extrasType === "BYE" || event.extrasType === "LEG_BYE") {
    return event.extrasRuns;
  }
  if (event.extrasType === "NO_BALL") {
    if ((event.associatedExtrasRuns ?? 0) > 0) {
      return event.associatedExtrasRuns ?? 0;
    }
    return event.runsBatter;
  }
  return event.runsBatter;
}

export function shouldRotateForRuns(event: BallEvent): boolean {
  return completedRunningRuns(event) % 2 === 1;
}

export function calculateNextBatters(input: {
  strikerId: string;
  nonStrikerId: string;
  event: BallEvent;
  nextLegalBalls: number;
  rules: RuleProfile;
}): { strikerId: string; nonStrikerId: string } {
  let strikerId = input.strikerId;
  let nonStrikerId = input.nonStrikerId;

  if (shouldRotateForRuns(input.event)) {
    [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
  }

  if (calculateLegalEndOfOver(input.event, input.nextLegalBalls, input.rules)) {
    [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
  }

  return { strikerId, nonStrikerId };
}

function calculateLegalEndOfOver(
  event: BallEvent,
  nextLegalBalls: number,
  rules: RuleProfile,
): boolean {
  const legal =
    event.extrasType === "WIDE"
      ? rules.wideCountsAsLegalBall
      : event.extrasType === "NO_BALL"
        ? rules.noBallCountsAsLegalBall
        : true;

  return legal && isEndOfOver(nextLegalBalls, rules);
}
