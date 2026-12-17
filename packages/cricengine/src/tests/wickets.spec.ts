import { describe, expect, it } from "vitest";

import { applyBallEvent, generateScorecard } from "../engine";
import { ball, initialState, rules } from "./test-utils";
import type { WicketType } from "../types";

describe("wickets", () => {
  for (const type of [
    "BOWLED",
    "CAUGHT",
    "LBW",
    "STUMPED",
    "HIT_WICKET",
  ] as const) {
    it(`credits bowler for ${type}`, () => {
      const scorecard = generateScorecard({
        events: [ball({ wicket: { type, outPlayerId: "p1" } })],
        rules,
      });

      expect(scorecard.wickets).toBe(1);
      expect(scorecard.bowlers[0]?.wickets).toBe(1);
    });
  }

  for (const type of ["RETIRED_OUT", "RETIRED_HURT"] as WicketType[]) {
    it(`does not credit bowler for ${type}`, () => {
      const scorecard = generateScorecard({
        events: [ball({ wicket: { type, outPlayerId: "p1" } })],
        rules,
      });

      expect(scorecard.bowlers[0]?.wickets).toBe(0);
    });
  }

  it("increments wickets in live state", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({ wicket: { type: "CAUGHT", outPlayerId: "p1" } }),
      rules,
    });

    expect(result.nextState.wickets).toBe(1);
  });
});
