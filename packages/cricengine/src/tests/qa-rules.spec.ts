import { describe, expect, it } from "vitest";

import {
  applyBallEvent,
  calculatePlayerMatchStats,
  calculateResult,
  emptyMatchState,
  fplSevenOverRules,
  generateScorecard,
  previewCorrectionReplay,
  recalculateFromEvents,
  standardRules,
} from "../index.js";

describe("Cricket Core QA & Architecture Rule Fixes", () => {
  it("S03: rejects non-squad players, mismatched active crease, and non-squad fielders", () => {
    const state = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
    });

    const badStriker = applyBallEvent({
      currentState: state,
      battingSquadIds: ["p1", "p2", "p3"],
      bowlingSquadIds: ["b1", "b2"],
      event: {
        strikerId: "outsider",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 1,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
      },
      rules: fplSevenOverRules,
    });
    expect(badStriker.validationErrors).toContain(
      "striker is not in the batting playing squad",
    );
    expect(badStriker.validationErrors).toContain(
      "active striker and non-striker must match current batting pair",
    );

    const badBowlerAndFielder = applyBallEvent({
      currentState: state,
      battingSquadIds: ["p1", "p2", "p3"],
      bowlingSquadIds: ["b1", "b2"],
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "p3",
        runsBatter: 0,
        extrasType: null,
        extrasRuns: 0,
        wicket: { type: "CAUGHT", outPlayerId: "p1", fielderId: "p3" },
      },
      rules: fplSevenOverRules,
    });
    expect(badBowlerAndFielder.validationErrors).toContain(
      "bowler is not in the bowling playing squad",
    );
    expect(badBowlerAndFielder.validationErrors).toContain(
      "fielder is not in the bowling playing squad",
    );
  });

  it("S05: rejects striker-only dismissals on non-striker or with batter runs, while allowing non-striker run-out", () => {
    const state = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
    });

    const caughtNonStriker = applyBallEvent({
      currentState: state,
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 0,
        extrasType: null,
        extrasRuns: 0,
        wicket: { type: "CAUGHT", outPlayerId: "p2", fielderId: "b2" },
      },
      rules: fplSevenOverRules,
    });
    expect(caughtNonStriker.validationErrors).toContain(
      "CAUGHT dismissal can only apply to the striker",
    );

    const bowledWithBatRuns = applyBallEvent({
      currentState: state,
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 1,
        extrasType: null,
        extrasRuns: 0,
        wicket: { type: "BOWLED", outPlayerId: "p1" },
      },
      rules: fplSevenOverRules,
    });
    expect(bowledWithBatRuns.validationErrors).toContain(
      "BOWLED dismissal cannot include batter runs",
    );

    const validRunOut = applyBallEvent({
      currentState: state,
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 1,
        extrasType: null,
        extrasRuns: 0,
        wicket: { type: "RUN_OUT", outPlayerId: "p2", fielderId: "b2" },
        newBatterId: "p3",
      },
      rules: fplSevenOverRules,
    });
    expect(validRunOut.validationErrors).toEqual([]);
    expect(validRunOut.nextState.wickets).toBe(1);
    expect(validRunOut.nextState.dismissedBatterIds).toEqual(["p2"]);
  });

  it("S06: rejects invalid inline newBatterId and attributes delayed replacement to normalizedEvent", () => {
    const initial = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
    });

    const badInline = applyBallEvent({
      currentState: initial,
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 0,
        extrasType: null,
        extrasRuns: 0,
        wicket: { type: "BOWLED", outPlayerId: "p1" },
        newBatterId: "p2",
      },
      rules: fplSevenOverRules,
    });
    expect(badInline.validationErrors).toContain(
      "new batter must be a different eligible player",
    );

    const wicketNoReplacement = applyBallEvent({
      currentState: initial,
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 0,
        extrasType: null,
        extrasRuns: 0,
        wicket: { type: "BOWLED", outPlayerId: "p1" },
      },
      rules: fplSevenOverRules,
    });
    expect(wicketNoReplacement.validationErrors).toEqual([]);
    expect(wicketNoReplacement.nextState.awaitingNewBatter).toBe(true);

    // Delayed replacement on the next ball: client sends stale strikerId "p1" plus newBatterId "p3"
    const nextBallWithDelayedSub = applyBallEvent({
      currentState: wicketNoReplacement.nextState,
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 4,
        extrasType: null,
        extrasRuns: 0,
        wicket: null,
        newBatterId: "p3",
      },
      rules: fplSevenOverRules,
    });

    expect(nextBallWithDelayedSub.validationErrors).toEqual([]);
    expect(nextBallWithDelayedSub.normalizedEvent.strikerId).toBe("p3");

    const stats = calculatePlayerMatchStats({
      events: [
        wicketNoReplacement.normalizedEvent,
        nextBallWithDelayedSub.normalizedEvent,
      ],
      rules: fplSevenOverRules,
    });
    expect(stats.find((s) => s.playerId === "p3")?.batting?.runs).toBe(4);
    expect(stats.find((s) => s.playerId === "p1")?.batting?.runs).toBe(0);
  });

  it("S07: previewCorrectionReplay detects strike mismatch and realigns strike when requested", () => {
    const initial = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
    });

    const events = [
      // Edited ball #1: changed from 0 runs to 1 run (now p2 should be on strike for ball #2)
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
      initialState: initial,
      events,
      targetSequenceNumber: 1,
      rules: fplSevenOverRules,
      resolutionMode: "STRICT",
    });
    expect(strictPreview.hasConflicts).toBe(true);
    expect(strictPreview.conflicts[0]?.kind).toBe("STRIKE_MISMATCH");

    const realigned = previewCorrectionReplay({
      initialState: initial,
      events,
      targetSequenceNumber: 1,
      rules: fplSevenOverRules,
      resolutionMode: "REALIGN_STRIKE",
    });
    expect(realigned.conflicts[0]?.kind).toBe("STRIKE_MISMATCH");
    expect(realigned.resolvedEvents[1]?.strikerId).toBe("p2");
    expect(realigned.state.score).toBe(5);

    const completedConflict = previewCorrectionReplay({
      initialState: emptyMatchState({
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        target: 4,
        score: 0,
      }),
      events: [
        {
          id: "w1",
          sequenceNumber: 1,
          strikerId: "p1",
          nonStrikerId: "p2",
          bowlerId: "b1",
          runsBatter: 4,
          extrasType: null,
          extrasRuns: 0,
          wicket: null,
        },
        {
          id: "w2",
          sequenceNumber: 2,
          strikerId: "p1",
          nonStrikerId: "p2",
          bowlerId: "b1",
          runsBatter: 1,
          extrasType: null,
          extrasRuns: 0,
          wicket: null,
        },
      ],
      targetSequenceNumber: 1,
      rules: fplSevenOverRules,
      resolutionMode: "REALIGN_STRIKE",
    });
    expect(completedConflict.conflicts[0]?.kind).toBe(
      "INNINGS_ALREADY_COMPLETE",
    );
  });

  it("S08 & S09: winning wide completes chase before stumping/bowler prompt and respects lastManBatting margin", () => {
    const chaseState = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
      target: 11,
      score: 10,
      requiredRuns: 1,
      wickets: 5,
    });

    const winningWide = applyBallEvent({
      currentState: chaseState,
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 0,
        extrasType: "WIDE",
        extrasRuns: 1,
        wicket: null,
      },
      rules: fplSevenOverRules,
    });
    expect(winningWide.validationErrors).toEqual([]);
    expect(winningWide.nextState.score).toBe(11);
    expect(winningWide.nextState.isInningsComplete).toBe(true);
    expect(winningWide.nextState.awaitingNewBowler).toBe(false);

    const lastManRules = {
      ...standardRules,
      playersPerSide: 7,
      lastManBatting: true,
    };
    const result = calculateResult({
      firstInnings: {
        score: 50,
        wickets: 4,
        battingTeamId: "tA",
      },
      secondInnings: {
        score: 51,
        wickets: 5,
        battingTeamId: "tB",
      },
      rules: lastManRules,
    });
    expect(result.winnerTeamId).toBe("tB");
    expect(result.margin).toBe(2);
    expect(result.message).toBe("tB won by 2 wickets");
  });

  it("S10 & S11: preserves lastOver wide + dot, formats wicket+extras, includes non-striker opener, and honors isBoundary=false", () => {
    const initial = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
    });

    const replayed = recalculateFromEvents({
      initialState: initial,
      rules: fplSevenOverRules,
      events: [
        {
          strikerId: "p1",
          nonStrikerId: "p2",
          bowlerId: "b1",
          runsBatter: 0,
          extrasType: "WIDE",
          extrasRuns: 1,
          wicket: null,
        },
        {
          strikerId: "p1",
          nonStrikerId: "p2",
          bowlerId: "b1",
          runsBatter: 4,
          isBoundary: false,
          extrasType: null,
          extrasRuns: 0,
          wicket: null,
        },
        {
          strikerId: "p1",
          nonStrikerId: "p2",
          bowlerId: "b1",
          runsBatter: 0,
          extrasType: "WIDE",
          extrasRuns: 1,
          wicket: { type: "STUMPED", outPlayerId: "p1", fielderId: "wk1" },
          newBatterId: "p3",
        },
      ],
    });

    expect(replayed.state.lastOver).toEqual(["1wd", "4", "1wd+W"]);
    const scorecard = generateScorecard({
      events: replayed.events,
      rules: fplSevenOverRules,
    });
    const p1 = scorecard.batters.find((b) => b.playerId === "p1");
    const p2 = scorecard.batters.find((b) => b.playerId === "p2");
    expect(p1?.runs).toBe(4);
    expect(p1?.fours).toBe(0);
    expect(p2).toBeDefined();
    expect(p2?.balls).toBe(0);
    expect(p2?.runs).toBe(0);
  });

  it("rules.md §3 regression: scores 4 + 1-run wide = 5 (1 legal ball), undo wide replay restores 4 (1 legal ball), incremental matches replay", () => {
    const initial = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
    });

    const ballFour = {
      id: "ev_four",
      sequenceNumber: 1,
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
      runsBatter: 4,
      extrasType: null,
      extrasRuns: 0,
      wicket: null,
    } as const;

    const ballWide = {
      id: "ev_wide",
      sequenceNumber: 2,
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
      runsBatter: 0,
      extrasType: "WIDE" as const,
      extrasRuns: 1,
      wicket: null,
    };

    const afterFour = applyBallEvent({
      currentState: initial,
      event: ballFour,
      rules: standardRules,
    });
    expect(afterFour.validationErrors).toEqual([]);

    const afterWide = applyBallEvent({
      currentState: afterFour.nextState,
      event: ballWide,
      rules: standardRules,
    });
    expect(afterWide.validationErrors).toEqual([]);
    expect(afterWide.nextState.score).toBe(5);
    expect(afterWide.nextState.legalBalls).toBe(1);

    const replayBoth = recalculateFromEvents({
      initialState: initial,
      events: [ballFour, ballWide],
      rules: standardRules,
    });
    expect(replayBoth.state).toEqual(afterWide.nextState);

    const replayAfterUndoWide = recalculateFromEvents({
      initialState: initial,
      events: [ballFour, { ...ballWide, isVoided: true }],
      rules: standardRules,
    });
    expect(replayAfterUndoWide.state.score).toBe(4);
    expect(replayAfterUndoWide.state.legalBalls).toBe(1);
    expect(replayAfterUndoWide.state.strikerId).toBe("p1");
  });

  it("covers associatedExtras validation, dismissed batter return rejection, and free-hit dismissal guard", () => {
    const initial = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
      dismissedBatterIds: ["p_out"],
      freeHitPending: true,
    });

    const badAssociated = applyBallEvent({
      currentState: initial,
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 1,
        extrasType: "NO_BALL",
        extrasRuns: 1,
        associatedExtrasType: "BYE",
        associatedExtrasRuns: 0,
        wicket: null,
      },
      rules: standardRules,
    });
    expect(badAssociated.validationErrors).toContain(
      "no-ball cannot combine batter runs with byes or leg-byes",
    );
    expect(badAssociated.validationErrors).toContain(
      "associated extras must include at least 1 run",
    );

    const dismissedAtCrease = applyBallEvent({
      currentState: initial,
      event: {
        strikerId: "p_out",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 0,
        extrasType: null,
        extrasRuns: 0,
        wicket: { type: "BOWLED", outPlayerId: "p_out" },
      },
      rules: standardRules,
    });
    expect(dismissedAtCrease.validationErrors).toContain(
      "dismissed batter cannot bat again",
    );
    expect(dismissedAtCrease.validationErrors).toContain(
      "dismissal is not permitted on a free hit",
    );
  });

  it("caps wickets-to-all-out at confirmed batting squad size and scales chase wicket margin", () => {
    const start = emptyMatchState({
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
    });
    const wicket = applyBallEvent({
      currentState: start,
      battingSquadIds: ["p1", "p2"],
      bowlingSquadIds: ["b1", "b2"],
      event: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        runsBatter: 0,
        extrasType: null,
        extrasRuns: 0,
        wicket: { type: "BOWLED", outPlayerId: "p1" },
      },
      rules: { ...fplSevenOverRules, playersPerSide: 9, lastManBatting: false },
    });

    expect(wicket.validationErrors).toEqual([]);
    expect(wicket.nextState.isInningsComplete).toBe(true);
    expect(wicket.nextState.status).toBe("COMPLETED");
    expect(wicket.nextState.awaitingNewBatter).toBe(false);

    const chaseResult = calculateResult({
      firstInnings: { battingTeamId: "teamA", score: 10, wickets: 1 },
      secondInnings: { battingTeamId: "teamB", score: 11, wickets: 0 },
      rules: { ...fplSevenOverRules, playersPerSide: 9, lastManBatting: false },
      secondInningsSquadSize: 2,
    });
    expect(chaseResult.type).toBe("WIN_BY_WICKETS");
    expect(chaseResult.margin).toBe(1);
  });
});
