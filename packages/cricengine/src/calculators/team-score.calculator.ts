import type { BallEvent } from "../types";

export function calculateLegalBall(event: BallEvent): boolean {
  if (event.extrasType === "WIDE") {
    return event.isLegalBall ?? false;
  }

  if (event.extrasType === "NO_BALL") {
    return event.isLegalBall ?? false;
  }

  return event.isLegalBall ?? true;
}

export function associatedExtrasRuns(event: BallEvent): number {
  return event.associatedExtrasRuns ?? 0;
}

export function calculateTeamRuns(event: BallEvent): number {
  return event.runsBatter + event.extrasRuns + associatedExtrasRuns(event);
}
