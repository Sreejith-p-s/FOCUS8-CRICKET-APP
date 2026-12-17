import { describe, expect, it } from "vitest";

import {
  emptyMatchState,
  fplSevenOverRules,
  previewCorrectionReplay,
  type BallEvent,
} from "../index.js";

describe("previewCorrectionReplay & fplSevenOverRules", () => {
  it("flags strike conflict when dot is corrected to one before a four, and resolves to 5 off 2 legal balls", () => {
    const initialState = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
    });

    // Original: ball 1 = 0 (p1), ball 2 = 4 (p1).
    // Edited: ball 1 changed to 1 run (so p2 should be on strike for ball 2).
    const editedEvents: BallEvent[] = [
      {
        id: "e1",
        sequenceNumber: 1,
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 1,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      },
      {
        id: "e2",
        sequenceNumber: 2,
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 4,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      },
    ];

    const strictPreview = previewCorrectionReplay({
      initialState,
      events: editedEvents,
      rules: fplSevenOverRules,
      targetSequenceNumber: 1,
      resolutionMode: "STRICT",
    });

    expect(strictPreview.hasConflicts).toBe(true);
    expect(strictPreview.conflicts).toHaveLength(1);
    expect(strictPreview.conflicts[0]?.kind).toBe("STRIKE_MISMATCH");
    expect(strictPreview.conflicts[0]?.expectedStrikerId).toBe("p2");
    expect(strictPreview.conflicts[0]?.recordedStrikerId).toBe("p1");

    const realigned = previewCorrectionReplay({
      initialState,
      events: editedEvents,
      rules: fplSevenOverRules,
      targetSequenceNumber: 1,
      resolutionMode: "REALIGN_STRIKE",
    });

    expect(realigned.state.score).toBe(5);
    expect(realigned.state.legalBalls).toBe(2);
    expect(realigned.state.oversText).toBe("0.2");
    expect(realigned.resolvedEvents[1]?.strikerId).toBe("p2");
  });

  it("configures FPL 7-over 9-player preset with superOver disabled", () => {
    expect(fplSevenOverRules.maxOvers).toBe(7);
    expect(fplSevenOverRules.playersPerSide).toBe(9);
    expect(fplSevenOverRules.superOverEnabled).toBe(false);
    expect(fplSevenOverRules.maxOversPerBowler).toBe(2);
  });
});
