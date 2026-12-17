import { describe, expect, it } from "vitest";

import { applyBallEvent, generateScorecard } from "../engine";
import { ball, initialState, rules } from "./test-utils";

describe("wides", () => {
  it("adds extras without a legal ball", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({ extrasType: "WIDE", extrasRuns: 1 }),
      rules,
    });

    expect(result.nextState.score).toBe(1);
    expect(result.nextState.legalBalls).toBe(0);
    expect(result.normalizedEvent.isLegalBall).toBe(false);
  });

  it("counts against bowler and extras", () => {
    const scorecard = generateScorecard({
      events: [ball({ extrasType: "WIDE", extrasRuns: 2 })],
      rules,
    });

    expect(scorecard.extras.wides).toBe(2);
    expect(scorecard.bowlers[0]?.runs).toBe(2);
  });
});
