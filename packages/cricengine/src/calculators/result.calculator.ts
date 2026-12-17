import type { MatchResult, ResultInput } from "../types";

export function calculateResult(input: ResultInput): MatchResult {
  const target = input.firstInnings.score + 1;

  if (input.secondInnings.score >= target) {
    const sideSize =
      input.secondInningsSquadSize && input.secondInningsSquadSize > 0
        ? Math.min(input.rules.playersPerSide, input.secondInningsSquadSize)
        : input.rules.playersPerSide;
    const totalWickets = input.rules.lastManBatting
      ? sideSize
      : Math.max(1, sideSize - 1);
    const wicketsInHand = Math.max(
      0,
      totalWickets - input.secondInnings.wickets,
    );

    return {
      type: "WIN_BY_WICKETS",
      winnerTeamId: input.secondInnings.battingTeamId,
      margin: wicketsInHand,
      message: `${input.secondInnings.battingTeamId} won by ${wicketsInHand} wickets`,
    };
  }

  if (input.secondInnings.score === input.firstInnings.score) {
    return {
      type: "TIE",
      winnerTeamId: null,
      margin: null,
      message: "Match tied",
    };
  }

  const margin = input.firstInnings.score - input.secondInnings.score;
  return {
    type: "WIN_BY_RUNS",
    winnerTeamId: input.firstInnings.battingTeamId,
    margin,
    message: `${input.firstInnings.battingTeamId} won by ${margin} runs`,
  };
}
