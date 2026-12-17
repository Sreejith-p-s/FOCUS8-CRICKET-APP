import type {
  ValidateBallEventInput,
  ValidationResult,
  WicketType,
} from "../types.js";

const batterRunValues = new Set([0, 1, 2, 3, 4, 5, 6]);
const freeHitAllowedDismissals = new Set<WicketType>([
  "RUN_OUT",
  "RETIRED_OUT",
  "RETIRED_HURT",
]);
const strikerOnlyDismissals = new Set<WicketType>([
  "BOWLED",
  "CAUGHT",
  "LBW",
  "STUMPED",
  "HIT_WICKET",
]);

export function validateBallEvent(
  input: ValidateBallEventInput & {
    battingSquadIds?: string[] | undefined;
    bowlingSquadIds?: string[] | undefined;
  },
): ValidationResult {
  const errors: string[] = [];
  const { event, rules, currentState, battingSquadIds, bowlingSquadIds } =
    input;

  if (!event.strikerId) errors.push("strikerId is required");
  if (!event.nonStrikerId) errors.push("nonStrikerId is required");
  if (!event.bowlerId) errors.push("bowlerId is required");
  if (event.strikerId === event.nonStrikerId) {
    errors.push("strikerId and nonStrikerId must be different");
  }
  if (!batterRunValues.has(event.runsBatter)) {
    errors.push("runsBatter must be one of 0, 1, 2, 3, 4, 5, 6");
  }
  if (!Number.isSafeInteger(event.extrasRuns) || event.extrasRuns < 0) {
    errors.push("extrasRuns must be a nonnegative safe integer");
  }
  if (event.extrasType === null && event.extrasRuns !== 0) {
    errors.push("extrasRuns requires an extrasType");
  }

  const associatedType = event.associatedExtrasType ?? null;
  const associatedRuns = event.associatedExtrasRuns ?? 0;
  if (!Number.isSafeInteger(associatedRuns) || associatedRuns < 0) {
    errors.push("associatedExtrasRuns must be a nonnegative safe integer");
  }
  if (associatedType === null && associatedRuns !== 0) {
    errors.push("associatedExtrasRuns requires an associatedExtrasType");
  }
  if (associatedType !== null && event.extrasType !== "NO_BALL") {
    errors.push("associated extras are only permitted on a no-ball");
  }
  if (associatedType !== null && event.runsBatter !== 0) {
    errors.push("no-ball cannot combine batter runs with byes or leg-byes");
  }
  if (associatedType !== null && associatedRuns < 1) {
    errors.push("associated extras must include at least 1 run");
  }

  // S03: Enforce authorized batting/bowling squad membership & active crease when provided
  if (battingSquadIds) {
    const batSet = new Set(battingSquadIds);
    if (event.strikerId && !batSet.has(event.strikerId)) {
      errors.push("striker is not in the batting playing squad");
    }
    if (event.nonStrikerId && !batSet.has(event.nonStrikerId)) {
      errors.push("non-striker is not in the batting playing squad");
    }
    if (event.newBatterId && !batSet.has(event.newBatterId)) {
      errors.push("incoming batter is not in the batting playing squad");
    }
  }
  if (bowlingSquadIds) {
    const bowlSet = new Set(bowlingSquadIds);
    if (event.bowlerId && !bowlSet.has(event.bowlerId)) {
      errors.push("bowler is not in the bowling playing squad");
    }
    if (event.wicket?.fielderId && !bowlSet.has(event.wicket.fielderId)) {
      errors.push("fielder is not in the bowling playing squad");
    }
  }
  if (
    battingSquadIds &&
    currentState?.strikerId &&
    currentState?.nonStrikerId
  ) {
    if (
      event.strikerId !== currentState.strikerId ||
      event.nonStrikerId !== currentState.nonStrikerId
    ) {
      errors.push(
        "active striker and non-striker must match current batting pair",
      );
    }
  }

  if (
    event.wicket &&
    ![event.strikerId, event.nonStrikerId].includes(event.wicket.outPlayerId)
  ) {
    errors.push("dismissed player must be a current batter");
  }
  // S05: Dismissal-specific eligibility & bat-run rules
  if (event.wicket && strikerOnlyDismissals.has(event.wicket.type)) {
    if (event.wicket.outPlayerId !== event.strikerId) {
      errors.push(
        `${event.wicket.type} dismissal can only apply to the striker`,
      );
    }
    if (event.runsBatter > 0) {
      errors.push(`${event.wicket.type} dismissal cannot include batter runs`);
    }
  }
  if (
    event.wicket &&
    event.extrasType === "NO_BALL" &&
    !["RUN_OUT", "RETIRED_OUT", "RETIRED_HURT"].includes(event.wicket.type)
  ) {
    errors.push("dismissal is not permitted on a no-ball");
  }
  if (
    event.wicket &&
    event.extrasType === "WIDE" &&
    ["BOWLED", "CAUGHT", "LBW"].includes(event.wicket.type)
  ) {
    errors.push("dismissal is not permitted on a wide");
  }
  if (event.extrasType === "WIDE" && event.extrasRuns < 1) {
    errors.push("wide must include at least 1 extra run");
  }
  if (event.extrasType === "WIDE" && event.runsBatter !== 0) {
    errors.push("wide cannot include batter runs");
  }
  if (event.extrasType === "NO_BALL" && event.extrasRuns < 1) {
    errors.push("no-ball must include at least 1 extra run");
  }
  if (
    (event.extrasType === "BYE" || event.extrasType === "LEG_BYE") &&
    event.runsBatter !== 0
  ) {
    errors.push("bye and leg bye cannot include batter runs");
  }
  if (event.wicket?.type === "RETIRED_OUT" && !rules.allowRetiredOut) {
    errors.push("retired out is not allowed by the active rules");
  }
  if (event.wicket && !event.wicket.outPlayerId) {
    errors.push("wicket.outPlayerId is required when wicket is present");
  }

  // S06: Validate incoming batter both when awaitingNewBatter and when provided inline on a wicket event
  if (currentState?.awaitingNewBatter) {
    if (!event.newBatterId) {
      errors.push("a new batter must be selected before the next delivery");
    } else if (currentState.dismissedBatterIds?.includes(event.newBatterId)) {
      errors.push("dismissed batter cannot return to bat");
    } else if (
      event.newBatterId === currentState.strikerId ||
      event.newBatterId === currentState.nonStrikerId
    ) {
      errors.push("new batter must not already be at the crease");
    }
  } else if (event.wicket && event.newBatterId) {
    const survivor =
      event.wicket.outPlayerId === event.strikerId
        ? event.nonStrikerId
        : event.strikerId;
    if (
      event.newBatterId === survivor ||
      event.newBatterId === event.wicket.outPlayerId
    ) {
      errors.push("new batter must be a different eligible player");
    } else if (currentState?.dismissedBatterIds?.includes(event.newBatterId)) {
      errors.push("dismissed batter cannot return to bat");
    }
  } else if (currentState?.dismissedBatterIds) {
    if (
      currentState.dismissedBatterIds.includes(event.strikerId) ||
      currentState.dismissedBatterIds.includes(event.nonStrikerId)
    ) {
      errors.push("dismissed batter cannot bat again");
    }
  }

  if (currentState?.freeHitPending && event.wicket) {
    if (!freeHitAllowedDismissals.has(event.wicket.type)) {
      errors.push("dismissal is not permitted on a free hit");
    }
  }

  if (
    rules.allowConsecutiveOvers === false &&
    currentState?.awaitingNewBowler &&
    currentState.previousOverBowlerId === event.bowlerId
  ) {
    errors.push("same bowler cannot bowl consecutive overs");
  }

  if (
    currentState &&
    rules.maxOversPerBowler !== null &&
    rules.maxOversPerBowler > 0
  ) {
    const maxBalls = rules.maxOversPerBowler * rules.ballsPerOver;
    const bowled = currentState.bowlerBalls[event.bowlerId] ?? 0;
    const willCount =
      event.extrasType === "WIDE"
        ? rules.wideCountsAsLegalBall
        : event.extrasType === "NO_BALL"
          ? rules.noBallCountsAsLegalBall
          : true;
    if (willCount && bowled >= maxBalls) {
      errors.push("bowler has no overs remaining under the quota");
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
