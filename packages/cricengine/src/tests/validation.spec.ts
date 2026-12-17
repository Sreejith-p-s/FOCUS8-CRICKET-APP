import { describe, expect, it } from "vitest";
import { validateBallEvent } from "../validators/ball-event.validator.js";
import { ball, rules } from "./test-utils.js";

describe("delivery validation", () => {
  it.each([-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid extras %s",
    (extrasRuns) => {
      expect(
        validateBallEvent({
          event: ball({ extrasType: "WIDE", extrasRuns }),
          rules,
        }).valid,
      ).toBe(false);
    },
  );
  it("rejects unclassified extras", () => {
    expect(
      validateBallEvent({ event: ball({ extrasRuns: 1 }), rules }).valid,
    ).toBe(false);
  });
  it("rejects a wicket for a player not batting", () => {
    expect(
      validateBallEvent({
        event: ball({ wicket: { type: "RUN_OUT", outPlayerId: "other" } }),
        rules,
      }).valid,
    ).toBe(false);
  });
  it.each(["WIDE", "NO_BALL"] as const)(
    "rejects caught on %s",
    (extrasType) => {
      expect(
        validateBallEvent({
          event: ball({
            extrasType,
            extrasRuns: 1,
            wicket: { type: "CAUGHT", outPlayerId: "p1" },
          }),
          rules,
        }).valid,
      ).toBe(false);
    },
  );
  it("allows a non-striker run-out on a no-ball", () => {
    expect(
      validateBallEvent({
        event: ball({
          extrasType: "NO_BALL",
          extrasRuns: 1,
          wicket: { type: "RUN_OUT", outPlayerId: "p2" },
        }),
        rules,
      }).valid,
    ).toBe(true);
  });
});
