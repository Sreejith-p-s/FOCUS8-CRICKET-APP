import { describe, expect, it } from "vitest";

import { recalculateFromEvents } from "../engine";
import { ball, initialState, rules } from "./test-utils";

describe("recalculate from events", () => {
  it("rebuilds state from non-voided ball events", () => {
    const result = recalculateFromEvents({
      initialState: initialState(),
      events: [
        ball({ runsBatter: 4 }),
        ball({ extrasType: "WIDE", extrasRuns: 1 }),
        ball({ runsBatter: 6, isVoided: true }),
        ball({ wicket: { type: "BOWLED", outPlayerId: "p1" } }),
      ],
      rules,
    });

    expect(result.state.score).toBe(5);
    expect(result.state.wickets).toBe(1);
    expect(result.state.legalBalls).toBe(2);
    expect(result.events).toHaveLength(3);
  });
});
