export type RevisionDecision = "apply" | "ignore-duplicate" | "gap-resync";

/**
 * Compares an incoming live-score version/revision against the last applied one.
 * Duplicate or older versions are ignored; gaps (> +1) trigger a snapshot resync.
 */
export function evaluateLiveRevision(
  currentVersion: number | null,
  incomingVersion?: number | null,
): RevisionDecision {
  if (typeof incomingVersion !== "number" || Number.isNaN(incomingVersion)) {
    return "apply";
  }
  if (currentVersion === null) {
    return "apply";
  }
  if (incomingVersion <= currentVersion) {
    return "ignore-duplicate";
  }
  if (incomingVersion > currentVersion + 1) {
    return "gap-resync";
  }
  return "apply";
}
