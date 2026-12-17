import { describe, expect, it } from "vitest";
import { closeInningsState, createChaseState } from "../innings.js";
import { initialState, rules } from "./test-utils.js";

describe("chase initialization", () => {
  it("switches sides and derives the target and available balls", () => {
    expect(
      createChaseState(
        initialState({
          score: 42,
          battingTeamId: "a",
          bowlingTeamId: "b",
          isInningsComplete: true,
          status: "COMPLETED",
        }),
        { ...rules, maxOvers: 7 },
      ),
    ).toMatchObject({
      inningsNumber: 2,
      battingTeamId: "b",
      bowlingTeamId: "a",
      target: 43,
      requiredRuns: 43,
      ballsRemaining: 42,
      score: 0,
    });
  });
  it("refuses a chase before the first innings ends", () => {
    expect(() => createChaseState(initialState(), rules)).toThrow(
      "first innings must be completed",
    );
  });

  it("closes a live innings cleanly and clears pending batter/bowler prompts", () => {
    const closed = closeInningsState(
      initialState({
        awaitingNewBatter: true,
        vacantEnd: "striker",
        awaitingNewBowler: true,
        score: 30,
        wickets: 4,
      }),
    );
    expect(closed).toMatchObject({
      score: 30,
      wickets: 4,
      awaitingNewBatter: false,
      vacantEnd: null,
      awaitingNewBowler: false,
      status: "COMPLETED",
      isInningsComplete: true,
    });
  });
});
