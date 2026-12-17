import { describe, expect, it } from "vitest";

import {
  aggregateCareer,
  calculateCareerRates,
  calculateRequiredRunRate,
  calculateRunRate,
  determineFirstBattingTeam,
  formatMatchResultMessage,
  getEligibleIncomingBatters,
} from "../index.js";

describe("Cricengine career aggregation & rates (Player Legacy Section 1 & 8)", () => {
  it("computes the Amit worked example through completion, not-out, and post-correction", () => {
    const match1 = {
      battingRuns: 36,
      battingBalls: 24,
      fours: 4,
      sixes: 1,
      battingOut: true,
      bowlingBalls: 0,
      bowlingRuns: 0,
      bowlingWickets: 0,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
    };

    const afterMatch1 = aggregateCareer([match1]);
    expect(afterMatch1).toMatchObject({
      matches: 1,
      battingInnings: 1,
      runs: 36,
      balls: 24,
      notOuts: 0,
      highestScore: 36,
    });
    expect(calculateCareerRates(afterMatch1)).toMatchObject({
      battingAverage: 36,
      battingStrikeRate: 150,
    });

    const match2 = {
      battingRuns: 22,
      battingBalls: 15,
      fours: 2,
      sixes: 0,
      battingOut: false,
      bowlingBalls: 0,
      bowlingRuns: 0,
      bowlingWickets: 0,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
    };

    const afterMatch2 = aggregateCareer([match1, match2]);
    expect(afterMatch2).toMatchObject({
      matches: 2,
      battingInnings: 2,
      runs: 58,
      balls: 39,
      notOuts: 1,
      highestScore: 36,
    });
    expect(calculateCareerRates(afterMatch2)).toMatchObject({
      battingAverage: 58,
      battingStrikeRate: 148.72,
    });

    const correctedMatch2 = { ...match2, battingRuns: 20 };
    const afterCorrection = aggregateCareer([match1, correctedMatch2]);
    expect(afterCorrection).toMatchObject({
      matches: 2,
      battingInnings: 2,
      runs: 56,
      balls: 39,
      notOuts: 1,
    });
    expect(calculateCareerRates(afterCorrection)).toMatchObject({
      battingAverage: 56,
      battingStrikeRate: 143.59,
    });
  });

  it("distinguishes did-not-bat, zero-ball dismissal, zero not-out, no dismissals, wicketless spells, and best-figure ties", () => {
    const didNotBat = {
      battingRuns: 0,
      battingBalls: 0,
      fours: 0,
      sixes: 0,
      battingOut: false,
      bowlingBalls: 12,
      bowlingRuns: 18,
      bowlingWickets: 0,
      catches: 1,
      runOuts: 0,
      stumpings: 0,
    };
    const zeroBallOut = {
      battingRuns: 0,
      battingBalls: 0,
      fours: 0,
      sixes: 0,
      battingOut: true,
      bowlingBalls: 12,
      bowlingRuns: 10,
      bowlingWickets: 0,
      catches: 0,
      runOuts: 1,
      stumpings: 0,
    };
    const zeroNotOut = {
      battingRuns: 0,
      battingBalls: 0,
      fours: 0,
      sixes: 0,
      battingOut: false,
      batted: true,
      bowlingBalls: 0,
      bowlingRuns: 0,
      bowlingWickets: 0,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
    };

    const summary = aggregateCareer([didNotBat, zeroBallOut, zeroNotOut]);
    expect(summary).toMatchObject({
      matches: 3,
      battingInnings: 2,
      runs: 0,
      notOuts: 1,
      bowlingInnings: 2,
      bowlingBalls: 24,
      bowlingRuns: 28,
      bowlingWickets: 0,
      bestBowlingWickets: 0,
      bestBowlingRuns: 10,
      catches: 1,
      runOuts: 1,
    });
    expect(calculateCareerRates(summary, 8)).toEqual({
      battingAverage: 0,
      battingStrikeRate: null,
      bowlingAverage: null,
      bowlingEconomy: 9.33,
      bowlingStrikeRate: null,
    });

    const unbeatenOnly = aggregateCareer([
      { ...zeroNotOut, battingRuns: 25, battingBalls: 10 },
    ]);
    expect(calculateCareerRates(unbeatenOnly).battingAverage).toBeNull();

    const tiedBest = aggregateCareer([
      { ...didNotBat, bowlingWickets: 2, bowlingRuns: 20 },
      { ...didNotBat, bowlingWickets: 2, bowlingRuns: 12 },
    ]);
    expect(tiedBest).toMatchObject({
      bestBowlingWickets: 2,
      bestBowlingRuns: 12,
    });
  });

  it("tracks fifties and hundreds boundaries cleanly", () => {
    const boundaries = aggregateCareer([
      {
        battingRuns: 49,
        battingBalls: 30,
        fours: 5,
        sixes: 1,
        battingOut: true,
        bowlingBalls: 0,
        bowlingRuns: 0,
        bowlingWickets: 0,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
      },
      {
        battingRuns: 50,
        battingBalls: 31,
        fours: 6,
        sixes: 1,
        battingOut: false,
        bowlingBalls: 0,
        bowlingRuns: 0,
        bowlingWickets: 0,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
      },
      {
        battingRuns: 99,
        battingBalls: 55,
        fours: 10,
        sixes: 3,
        battingOut: true,
        bowlingBalls: 0,
        bowlingRuns: 0,
        bowlingWickets: 0,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
      },
      {
        battingRuns: 100,
        battingBalls: 56,
        fours: 11,
        sixes: 4,
        battingOut: false,
        bowlingBalls: 0,
        bowlingRuns: 0,
        bowlingWickets: 0,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
      },
    ]);

    expect(boundaries).toMatchObject({
      fifties: 2,
      hundreds: 1,
      highestScore: 100,
    });
  });

  it("provides consolidated toss order, result formatting, run rates, and incoming batter filtering", () => {
    expect(
      determineFirstBattingTeam({
        teamAId: "a",
        teamBId: "b",
        tossWinnerId: "a",
        tossDecision: "BOWL",
      }),
    ).toBe("b");

    expect(
      formatMatchResultMessage({
        result: {
          type: "WIN_BY_WICKETS",
          winnerTeamId: "b",
          margin: 1,
          message: "",
        },
        teamAId: "a",
        teamAName: "Alpha",
        teamBId: "b",
        teamBName: "Beta",
      }),
    ).toBe("Beta won by 1 wicket");

    expect(calculateRunRate(24, 12, 6)).toBe(12);
    expect(calculateRunRate(0, 0, 6)).toBeNull();
    expect(calculateRequiredRunRate(12, 6, 6)).toBe(12);
    expect(calculateRequiredRunRate(12, 0, 6)).toBeNull();

    const filtered = getEligibleIncomingBatters({
      lineup: [
        { playerId: "p1", teamId: "a" },
        { playerId: "p2", teamId: "a" },
        { playerId: "p3", teamId: "a" },
        { playerId: "b1", teamId: "b" },
      ],
      battingTeamId: "a",
      strikerId: "p1",
      nonStrikerId: "p2",
      dismissedBatterIds: ["p1"],
    });
    expect(filtered.eligibleBatters.map((p) => p.playerId)).toEqual([
      "p2",
      "p3",
    ]);
    expect(filtered.eligibleIncomingBatters.map((p) => p.playerId)).toEqual([
      "p3",
    ]);
  });
});
