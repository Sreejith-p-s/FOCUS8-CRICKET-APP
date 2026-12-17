import { describe, expect, it } from "vitest";

import { generateScorecard } from "../engine";
import { ball, rules } from "./test-utils";

describe("scorecard", () => {
  it("summarizes batting, bowling, extras, and fall of wickets", () => {
    const scorecard = generateScorecard({
      events: [
        ball({ runsBatter: 4 }),
        ball({ extrasType: "NO_BALL", extrasRuns: 1, runsBatter: 6 }),
        ball({ extrasType: "LEG_BYE", extrasRuns: 1 }),
        ball({
          wicket: { type: "CAUGHT", outPlayerId: "p1", fielderId: "p8" },
        }),
      ],
      rules,
    });

    expect(scorecard.total).toBe(12);
    expect(scorecard.extras.total).toBe(2);
    expect(scorecard.batters.find((item) => item.playerId === "p1")?.runs).toBe(
      10,
    );
    expect(scorecard.bowlers[0]?.runs).toBe(11);
    expect(scorecard.fallOfWickets[0]).toEqual({
      score: 12,
      wicket: 1,
      playerId: "p1",
    });
  });
});
