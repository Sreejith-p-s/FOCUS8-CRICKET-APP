import { describe, expect, it } from "vitest";

import { generateScorecard } from "../engine";
import { ball, rules } from "./test-utils";

describe("run out", () => {
  it("does not credit the bowler", () => {
    const scorecard = generateScorecard({
      events: [
        ball({
          wicket: { type: "RUN_OUT", outPlayerId: "p2", fielderId: "p8" },
        }),
      ],
      rules,
    });

    expect(scorecard.wickets).toBe(1);
    expect(scorecard.bowlers[0]?.wickets).toBe(0);
  });

  it("tracks fielder run outs in player stats", async () => {
    const { calculatePlayerMatchStats } = await import("../engine");
    const stats = calculatePlayerMatchStats({
      events: [
        ball({
          wicket: { type: "RUN_OUT", outPlayerId: "p2", fielderId: "p8" },
        }),
      ],
      rules,
    });

    expect(stats.find((item) => item.playerId === "p8")?.fielding.runOuts).toBe(
      1,
    );
  });
});
