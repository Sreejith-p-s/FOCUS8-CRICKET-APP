import { describe, expect, it } from "vitest";

import { calculatePlayerMatchStats } from "../engine";
import { ball, rules } from "./test-utils";

describe("player match stats", () => {
  it("derives batting, bowling, and fielding stats", () => {
    const stats = calculatePlayerMatchStats({
      events: [
        ball({ runsBatter: 4 }),
        ball({
          wicket: { type: "CAUGHT", outPlayerId: "p1", fielderId: "p8" },
        }),
      ],
      rules,
    });

    expect(stats.find((item) => item.playerId === "p1")?.batting.runs).toBe(4);
    expect(stats.find((item) => item.playerId === "p9")?.bowling.wickets).toBe(
      1,
    );
    expect(stats.find((item) => item.playerId === "p8")?.fielding.catches).toBe(
      1,
    );
  });
});
