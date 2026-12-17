import { describe, expect, it } from "vitest";

import { applyBallEvent, calculateBallPosition, formatOvers } from "../index";
import { ball, initialState, rules } from "./test-utils";

describe("overs", () => {
  it("formats legal balls as overs", () => {
    expect(formatOvers(0, rules)).toBe("0.0");
    expect(formatOvers(5, rules)).toBe("0.5");
    expect(formatOvers(6, rules)).toBe("1.0");
  });

  it("completes innings at max overs", () => {
    const result = applyBallEvent({
      currentState: initialState({ legalBalls: 11, oversText: "1.5" }),
      event: ball(),
      rules,
    });

    expect(result.nextState.oversText).toBe("2.0");
    expect(result.nextState.isInningsComplete).toBe(true);
    expect(result.nextState.status).toBe("COMPLETED");
  });

  it("calculates persisted ball position", () => {
    expect(
      calculateBallPosition({
        legalBallsBefore: 5,
        isLegalBall: true,
        rules,
      }),
    ).toEqual({ overNumber: 0, ballInOver: 6, legalBallNumber: 6 });

    expect(
      calculateBallPosition({
        legalBallsBefore: 6,
        isLegalBall: false,
        rules,
      }),
    ).toEqual({ overNumber: 1, ballInOver: 0, legalBallNumber: null });
  });
});
