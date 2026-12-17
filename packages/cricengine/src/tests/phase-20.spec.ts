import { describe, expect, it } from "vitest";

import {
  applyBallEvent,
  emptyMatchState,
  fplSevenOverRules,
} from "../index.js";

describe("Phase 20 Mandatory Developer Test Scenarios", () => {
  it("rejects same bowler bowling consecutive overs under FPL rules", () => {
    let state = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
    });

    for (let i = 0; i < 6; i += 1) {
      const res = applyBallEvent({
        currentState: state,
        event: {
          strikerId: state.strikerId,
          nonStrikerId: state.nonStrikerId,
          bowlerId: "b1",
          runsBatter: 0,
          extrasType: null,
          extrasRuns: 0,
          wicket: null,
        },
        rules: fplSevenOverRules,
      });
      expect(res.validationErrors).toEqual([]);
      state = res.nextState;
    }

    expect(state.oversText).toBe("1.0");
    expect(state.awaitingNewBowler).toBe(true);
    expect(state.previousOverBowlerId).toBe("b1");

    const consecutive = applyBallEvent({
      currentState: state,
      event: {
        strikerId: state.strikerId,
        nonStrikerId: state.nonStrikerId,
        bowlerId: "b1",
        runsBatter: 1,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      },
      rules: fplSevenOverRules,
    });
    expect(consecutive.validationErrors).toContain(
      "same bowler cannot bowl consecutive overs",
    );

    const nextBowler = applyBallEvent({
      currentState: state,
      event: {
        strikerId: state.strikerId,
        nonStrikerId: state.nonStrikerId,
        bowlerId: "b2",
        runsBatter: 1,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      },
      rules: fplSevenOverRules,
    });
    expect(nextBowler.validationErrors).toEqual([]);
    expect(nextBowler.nextState.awaitingNewBowler).toBe(false);
  });

  it("tracks dismissed batters and resolves end-of-over wicket vacant end accurately", () => {
    let state = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
      legalBalls: 5,
      countedBalls: 5,
      oversText: "0.5",
    });

    // Wicket on 6th legal ball (0.6): p1 caught, end of over swaps ends so p2 is striker and p1 is at nonStriker end
    const wicketBall = applyBallEvent({
      currentState: state,
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 0,
        extrasType: null,
        extrasRuns: 0,
        wicket: { type: "CAUGHT", outPlayerId: "p1", fielderId: "f1" },
      },
      rules: fplSevenOverRules,
    });

    expect(wicketBall.validationErrors).toEqual([]);
    state = wicketBall.nextState;
    expect(state.awaitingNewBatter).toBe(true);
    expect(state.awaitingNewBowler).toBe(true);
    expect(state.strikerId).toBe("p2");
    expect(state.vacantEnd).toBe("nonStriker");
    expect(state.dismissedBatterIds).toContain("p1");

    // Dismissed batter p1 cannot return as newBatterId
    const reEnterDismissed = applyBallEvent({
      currentState: state,
      event: {
        strikerId: state.strikerId,
        nonStrikerId: state.nonStrikerId,
        bowlerId: "b2",
        runsBatter: 0,
        extrasType: null,
        extrasRuns: 0,
        newBatterId: "p1",
        wicket: null,
      },
      rules: fplSevenOverRules,
    });
    expect(reEnterDismissed.validationErrors).toContain(
      "dismissed batter cannot return to bat",
    );

    // Eligible incoming batter p3 replaces vacant nonStriker end; p2 faces first ball of new over
    const resumed = applyBallEvent({
      currentState: state,
      event: {
        strikerId: state.strikerId,
        nonStrikerId: state.nonStrikerId,
        bowlerId: "b2",
        runsBatter: 1,
        extrasType: null,
        extrasRuns: 0,
        newBatterId: "p3",
        wicket: null,
      },
      rules: fplSevenOverRules,
    });
    expect(resumed.validationErrors).toEqual([]);
    expect(resumed.nextState.nonStrikerId).toBe("p2");
    expect(resumed.nextState.strikerId).toBe("p3");
  });
});
