import { describe, expect, it } from "vitest";

import { applyBallEvent } from "../engine";
import { ball, initialState, rules } from "./test-utils";

describe("strike rotation", () => {
  it("rotates on odd batter runs", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({ runsBatter: 1 }),
      rules,
    });

    expect(result.nextState.strikerId).toBe("p2");
    expect(result.nextState.nonStrikerId).toBe("p1");
  });

  it("does not rotate on even batter runs", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({ runsBatter: 2 }),
      rules,
    });

    expect(result.nextState.strikerId).toBe("p1");
    expect(result.nextState.nonStrikerId).toBe("p2");
  });

  it("combines odd run and end-over rotation", () => {
    const result = applyBallEvent({
      currentState: initialState({ legalBalls: 5, oversText: "0.5" }),
      event: ball({ runsBatter: 1 }),
      rules,
    });

    expect(result.nextState.oversText).toBe("1.0");
    expect(result.nextState.strikerId).toBe("p1");
    expect(result.nextState.nonStrikerId).toBe("p2");
  });
});
