import { describe, expect, it } from "vitest";

import { applyBallEvent } from "../engine";
import { ball, initialState, rules } from "./test-utils";

describe("runs", () => {
  for (const runsBatter of [0, 1, 2, 3, 4, 6]) {
    it(`adds ${runsBatter} batter runs`, () => {
      const result = applyBallEvent({
        currentState: initialState(),
        event: ball({ runsBatter }),
        rules,
      });

      expect(result.validationErrors).toEqual([]);
      expect(result.nextState.score).toBe(runsBatter);
      expect(result.nextState.legalBalls).toBe(1);
    });
  }
});
