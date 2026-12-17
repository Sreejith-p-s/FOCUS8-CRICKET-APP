import { describe, expect, it } from "vitest";
import {
  applyBallEvent,
  generateScorecard,
  recalculateFromEvents,
} from "../engine.js";
import { ball, initialState, rules } from "./test-utils.js";

describe("Phase 1 acceptance matrix (core)", () => {
  it("T07 wide plus one completed run adds 2 and rotates", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({ extrasType: "WIDE", extrasRuns: 2 }),
      rules,
    });
    expect(result.nextState).toMatchObject({
      score: 2,
      legalBalls: 0,
      countedBalls: 0,
      strikerId: "p2",
      nonStrikerId: "p1",
    });
  });

  it("T08 no-ball plus four sets free hit", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({
        extrasType: "NO_BALL",
        extrasRuns: 1,
        runsBatter: 4,
      }),
      rules,
    });
    expect(result.nextState).toMatchObject({
      score: 5,
      legalBalls: 0,
      freeHitPending: true,
    });
    expect(result.nextState.strikerId).toBe("p1");
  });

  it("T09 no-ball plus two byes", () => {
    const event = ball({
      extrasType: "NO_BALL",
      extrasRuns: 1,
      associatedExtrasType: "BYE",
      associatedExtrasRuns: 2,
    });
    const result = applyBallEvent({
      currentState: initialState(),
      event,
      rules,
    });
    expect(result.nextState.score).toBe(3);
    const scorecard = generateScorecard({ events: [event], rules });
    expect(scorecard.extras).toMatchObject({ noBalls: 1, byes: 2, total: 3 });
    expect(scorecard.bowlers[0]?.runs).toBe(1);
    expect(scorecard.batters[0]?.runs).toBe(0);
  });

  it("T10 wide during free hit keeps free hit pending", () => {
    const afterNoBall = applyBallEvent({
      currentState: initialState(),
      event: ball({ extrasType: "NO_BALL", extrasRuns: 1 }),
      rules,
    }).nextState;
    const afterWide = applyBallEvent({
      currentState: afterNoBall,
      event: ball({ extrasType: "WIDE", extrasRuns: 1 }),
      rules,
    });
    expect(afterWide.nextState.freeHitPending).toBe(true);
  });

  it("T11 caught on free hit is rejected", () => {
    const pending = initialState({ freeHitPending: true });
    const rejected = applyBallEvent({
      currentState: pending,
      event: ball({ wicket: { type: "CAUGHT", outPlayerId: "p1" } }),
      rules,
    });
    expect(rejected.validationErrors).toContain(
      "dismissal is not permitted on a free hit",
    );
  });

  it("T16 retired hurt does not increment wickets and awaits replacement", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({ wicket: { type: "RETIRED_HURT", outPlayerId: "p1" } }),
      rules,
    });
    expect(result.nextState.wickets).toBe(0);
    expect(result.nextState.awaitingNewBatter).toBe(true);
    expect(result.nextState.vacantEnd).toBe("striker");
  });

  it("T18 bowler quota rejects further legal deliveries", () => {
    const state = initialState({
      bowlerBalls: { p9: 12 },
    });
    const rejected = applyBallEvent({
      currentState: state,
      event: ball(),
      rules: { ...rules, maxOversPerBowler: 2, ballsPerOver: 6 },
    });
    expect(rejected.validationErrors).toContain(
      "bowler has no overs remaining under the quota",
    );
  });

  it("T20/T21 winning wide completes the chase immediately", () => {
    const won = applyBallEvent({
      currentState: initialState({ target: 1 }),
      event: ball({ extrasType: "WIDE", extrasRuns: 1 }),
      rules,
    });
    expect(won.nextState.isInningsComplete).toBe(true);
    expect(won.nextState.score).toBe(1);
  });

  it("T01 seven-over nine-player innings ends at 42 counted balls", () => {
    const result = recalculateFromEvents({
      initialState: initialState(),
      events: Array.from({ length: 42 }, () => ball()),
      rules: {
        ...rules,
        playersPerSide: 9,
        maxOvers: 7,
        maxOversPerBowler: null,
      },
    });
    expect(result.state).toMatchObject({
      countedBalls: 42,
      legalBalls: 42,
      oversText: "7.0",
      isInningsComplete: true,
    });
  });

  it("requires newBatterId after a wicket before the next delivery", () => {
    const afterWicket = applyBallEvent({
      currentState: initialState(),
      event: ball({ wicket: { type: "BOWLED", outPlayerId: "p1" } }),
      rules,
    }).nextState;
    expect(afterWicket.awaitingNewBatter).toBe(true);
    const blocked = applyBallEvent({
      currentState: afterWicket,
      event: ball({ strikerId: "p1", nonStrikerId: "p2" }),
      rules,
    });
    expect(blocked.validationErrors).toContain(
      "a new batter must be selected before the next delivery",
    );
    const resumed = applyBallEvent({
      currentState: afterWicket,
      event: ball({ newBatterId: "p3", strikerId: "p1", nonStrikerId: "p2" }),
      rules,
    });
    expect(resumed.validationErrors).toEqual([]);
    expect(resumed.nextState.awaitingNewBatter).toBe(false);
    expect(resumed.nextState.strikerId).toBe("p3");
  });
});
