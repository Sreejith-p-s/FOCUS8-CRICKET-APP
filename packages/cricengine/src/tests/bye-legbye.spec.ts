import { describe, expect, it } from "vitest";

import { applyBallEvent, generateScorecard } from "../engine";
import { ball, initialState, rules } from "./test-utils";

describe("byes and leg byes", () => {
  it("adds bye runs as legal extras", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({ extrasType: "BYE", extrasRuns: 2 }),
      rules,
    });

    expect(result.nextState.score).toBe(2);
    expect(result.nextState.legalBalls).toBe(1);
  });

  it("does not charge byes or leg byes to the bowler", () => {
    const scorecard = generateScorecard({
      events: [
        ball({ extrasType: "BYE", extrasRuns: 1 }),
        ball({ extrasType: "LEG_BYE", extrasRuns: 1 }),
      ],
      rules,
    });

    expect(scorecard.extras.total).toBe(2);
    expect(scorecard.bowlers[0]?.runs).toBe(0);
  });
});
