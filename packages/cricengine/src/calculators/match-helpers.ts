import type { MatchResult } from "../types.js";

export function determineFirstBattingTeam(input: {
  teamAId: string;
  teamBId: string;
  tossWinnerId: string | null;
  tossDecision: "BAT" | "BOWL" | null;
}): string {
  if (input.tossDecision === "BAT") {
    return input.tossWinnerId ?? input.teamAId;
  }
  return input.tossWinnerId === input.teamAId ? input.teamBId : input.teamAId;
}

export function formatMatchResultMessage(input: {
  result: MatchResult;
  teamAId: string;
  teamAName: string;
  teamBId: string;
  teamBName: string;
}): string {
  const teamName = (teamId: string) =>
    teamId === input.teamAId ? input.teamAName : input.teamBName;

  if (input.result.type === "WIN_BY_WICKETS" && input.result.winnerTeamId) {
    const margin = input.result.margin ?? 0;
    return `${teamName(input.result.winnerTeamId)} won by ${margin} wicket${margin === 1 ? "" : "s"}`;
  }
  if (input.result.type === "WIN_BY_RUNS" && input.result.winnerTeamId) {
    const margin = input.result.margin ?? 0;
    return `${teamName(input.result.winnerTeamId)} won by ${margin} run${margin === 1 ? "" : "s"}`;
  }
  if (input.result.type === "TIE") {
    return "Match tied";
  }
  return input.result.message;
}

export function calculateRunRate(
  runs: number,
  legalBalls: number,
  ballsPerOver = 6,
): number | null {
  if (legalBalls <= 0 || ballsPerOver <= 0) return null;
  return Number(((runs * ballsPerOver) / legalBalls).toFixed(2));
}

export function calculateRequiredRunRate(
  requiredRuns: number,
  ballsRemaining: number,
  ballsPerOver = 6,
): number | null {
  if (ballsRemaining <= 0 || ballsPerOver <= 0) return null;
  return Number(((requiredRuns * ballsPerOver) / ballsRemaining).toFixed(2));
}

export function getEligibleIncomingBatters<
  T extends { playerId: string; teamId: string },
>(input: {
  lineup: readonly T[];
  battingTeamId: string;
  strikerId: string;
  nonStrikerId: string;
  dismissedBatterIds?: readonly string[];
}): { eligibleBatters: T[]; eligibleIncomingBatters: T[] } {
  const dismissedSet = new Set(input.dismissedBatterIds ?? []);
  const eligibleBatters = input.lineup.filter(
    (p) => p.teamId === input.battingTeamId && !dismissedSet.has(p.playerId),
  );
  const eligibleIncomingBatters = eligibleBatters.filter(
    (p) => p.playerId !== input.strikerId && p.playerId !== input.nonStrikerId,
  );
  return { eligibleBatters, eligibleIncomingBatters };
}
