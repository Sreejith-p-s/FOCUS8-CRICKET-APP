import type { RuleProfile } from "../types";

export function formatOvers(legalBalls: number, rules: RuleProfile): string {
  const overs = Math.floor(legalBalls / rules.ballsPerOver);
  const balls = legalBalls % rules.ballsPerOver;
  return `${overs}.${balls}`;
}

export function isEndOfOver(legalBalls: number, rules: RuleProfile): boolean {
  return legalBalls > 0 && legalBalls % rules.ballsPerOver === 0;
}

export function maxLegalBalls(rules: RuleProfile): number {
  return rules.maxOvers * rules.ballsPerOver;
}

export function calculateBallPosition(input: {
  legalBallsBefore: number;
  isLegalBall: boolean;
  rules: RuleProfile;
}): {
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number | null;
} {
  return {
    overNumber: Math.floor(input.legalBallsBefore / input.rules.ballsPerOver),
    ballInOver: input.isLegalBall
      ? (input.legalBallsBefore % input.rules.ballsPerOver) + 1
      : input.legalBallsBefore % input.rules.ballsPerOver,
    legalBallNumber: input.isLegalBall ? input.legalBallsBefore + 1 : null,
  };
}
