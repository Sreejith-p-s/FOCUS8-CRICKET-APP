import { describe, expect, it } from "vitest";

import { applyBallEvent, generateScorecard } from "../engine";
import { ball, initialState, rules } from "./test-utils";

describe("no ball", () => {
  it("adds penalty and batter runs without a legal ball", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({ extrasType: "NO_BALL", extrasRuns: 1, runsBatter: 4 }),
      rules,
    });

    expect(result.nextState.score).toBe(5);
    expect(result.nextState.legalBalls).toBe(0);
  });

  it("credits batter runs and bowler conceded runs", () => {
    const scorecard = generateScorecard({
      events: [ball({ extrasType: "NO_BALL", extrasRuns: 1, runsBatter: 4 })],
      rules,
    });

    expect(scorecard.batters[0]?.runs).toBe(4);
    expect(scorecard.bowlers[0]?.runs).toBe(5);
  });
});
