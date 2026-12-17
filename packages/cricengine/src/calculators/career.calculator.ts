import type { WicketType } from "../types.js";

export type CareerMatchEntry = {
  battingRuns: number;
  battingBalls: number;
  fours: number;
  sixes: number;
  battingOut: boolean;
  dismissalType?: WicketType | null | undefined;
  batted?: boolean | undefined;
  bowlingBalls: number;
  bowlingRuns: number;
  bowlingWickets: number;
  catches: number;
  runOuts: number;
  stumpings: number;
};

export type CareerAggregate = {
  matches: number;
  battingInnings: number;
  runs: number;
  balls: number;
  highestScore: number;
  notOuts: number;
  fifties: number;
  hundreds: number;
  fours: number;
  sixes: number;
  bowlingInnings: number;
  bowlingBalls: number;
  bowlingRuns: number;
  bowlingWickets: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  catches: number;
  runOuts: number;
  stumpings: number;
};

export type CareerDerivedRates = {
  battingAverage: number | null;
  battingStrikeRate: number | null;
  bowlingAverage: number | null;
  bowlingEconomy: number | null;
  bowlingStrikeRate: number | null;
};

export function aggregateCareer(
  matchStats: readonly CareerMatchEntry[],
): CareerAggregate {
  const aggregate: CareerAggregate = {
    matches: matchStats.length,
    battingInnings: 0,
    runs: 0,
    balls: 0,
    highestScore: 0,
    notOuts: 0,
    fifties: 0,
    hundreds: 0,
    fours: 0,
    sixes: 0,
    bowlingInnings: 0,
    bowlingBalls: 0,
    bowlingRuns: 0,
    bowlingWickets: 0,
    bestBowlingWickets: 0,
    bestBowlingRuns: 0,
    catches: 0,
    runOuts: 0,
    stumpings: 0,
  };

  let seenBowlingSpell = false;

  for (const stat of matchStats) {
    const batted =
      stat.batted === true ||
      stat.battingBalls > 0 ||
      stat.battingRuns > 0 ||
      stat.battingOut ||
      stat.dismissalType === "RETIRED_HURT";
    if (batted) {
      aggregate.battingInnings += 1;
      if (!stat.battingOut) aggregate.notOuts += 1;
    }

    aggregate.runs += stat.battingRuns;
    aggregate.balls += stat.battingBalls;
    aggregate.highestScore = Math.max(aggregate.highestScore, stat.battingRuns);
    if (stat.battingRuns >= 100) aggregate.hundreds += 1;
    else if (stat.battingRuns >= 50) aggregate.fifties += 1;
    aggregate.fours += stat.fours;
    aggregate.sixes += stat.sixes;

    if (stat.bowlingBalls > 0) {
      aggregate.bowlingInnings += 1;
      if (
        !seenBowlingSpell ||
        stat.bowlingWickets > aggregate.bestBowlingWickets ||
        (stat.bowlingWickets === aggregate.bestBowlingWickets &&
          stat.bowlingRuns < aggregate.bestBowlingRuns)
      ) {
        aggregate.bestBowlingWickets = stat.bowlingWickets;
        aggregate.bestBowlingRuns = stat.bowlingRuns;
        seenBowlingSpell = true;
      }
    }
    aggregate.bowlingBalls += stat.bowlingBalls;
    aggregate.bowlingRuns += stat.bowlingRuns;
    aggregate.bowlingWickets += stat.bowlingWickets;

    aggregate.catches += stat.catches;
    aggregate.runOuts += stat.runOuts;
    aggregate.stumpings += stat.stumpings;
  }

  return aggregate;
}

export function calculateCareerRates(
  aggregate: Pick<
    CareerAggregate,
    | "battingInnings"
    | "notOuts"
    | "runs"
    | "balls"
    | "bowlingBalls"
    | "bowlingRuns"
    | "bowlingWickets"
  >,
  ballsPerOver = 6,
): CareerDerivedRates {
  const safeBallsPerOver = ballsPerOver > 0 ? ballsPerOver : 6;
  const dismissals = Math.max(0, aggregate.battingInnings - aggregate.notOuts);

  return {
    battingAverage:
      dismissals > 0 ? Number((aggregate.runs / dismissals).toFixed(2)) : null,
    battingStrikeRate:
      aggregate.balls > 0
        ? Number(((aggregate.runs * 100) / aggregate.balls).toFixed(2))
        : null,
    bowlingAverage:
      aggregate.bowlingWickets > 0
        ? Number((aggregate.bowlingRuns / aggregate.bowlingWickets).toFixed(2))
        : null,
    bowlingEconomy:
      aggregate.bowlingBalls > 0
        ? Number(
            (
              (aggregate.bowlingRuns * safeBallsPerOver) /
              aggregate.bowlingBalls
            ).toFixed(2),
          )
        : null,
    bowlingStrikeRate:
      aggregate.bowlingWickets > 0
        ? Number((aggregate.bowlingBalls / aggregate.bowlingWickets).toFixed(2))
        : null,
  };
}
