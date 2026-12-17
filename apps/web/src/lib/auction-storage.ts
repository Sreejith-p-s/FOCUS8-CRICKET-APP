import {
  createAuctionRecord,
  type AuctionRecord,
  type TeamId,
} from "@cricket-scorer/auction-core";

export const AUCTION_STORAGE_KEY = "focus-auction-2026";
export const AUCTION_CHANNEL = "focus-auction-2026";

const TEAM_IDS: readonly TeamId[] = [
  "SNCA",
  "FOCUS_8",
  "NIGHTOWLS",
  "XI_SHOTS_A",
  "XI_SHOTS_B",
];

function isTeamId(value: unknown): value is TeamId {
  return typeof value === "string" && TEAM_IDS.includes(value as TeamId);
}

function isRecord(value: unknown): value is AuctionRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Partial<AuctionRecord>;
  if (
    !Array.isArray(record.sales) ||
    typeof record.live !== "object" ||
    record.live === null
  ) {
    return false;
  }
  return (
    (record.lastAllocatedTeamId === null ||
      isTeamId(record.lastAllocatedTeamId)) &&
    typeof record.live.currentBid === "number" &&
    (record.live.currentBidder === null ||
      isTeamId(record.live.currentBidder)) &&
    typeof record.live.rtmOpen === "boolean"
  );
}

export function loadAuctionRecord(): AuctionRecord {
  if (typeof window === "undefined") {
    return createAuctionRecord();
  }
  const raw = window.localStorage.getItem(AUCTION_STORAGE_KEY);
  if (!raw) {
    return createAuctionRecord();
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed)) {
      return parsed;
    }
  } catch {
    return createAuctionRecord();
  }
  return createAuctionRecord();
}

export function saveAuctionRecord(record: AuctionRecord): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(AUCTION_STORAGE_KEY, JSON.stringify(record));
  window.dispatchEvent(new Event("focus-auction-updated"));
}
