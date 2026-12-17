export const BIDDING_TEAM_IDS = [
  "SNCA",
  "FOCUS_8",
  "NIGHTOWLS",
  "XI_SHOTS_A",
  "XI_SHOTS_B",
] as const;

export type TeamId = (typeof BIDDING_TEAM_IDS)[number];

export type MotherTeamId = TeamId | "KINGS_CLUB";

export type Pot = "A" | "B" | "C";

export type AuctionRound = 1 | 2;

export interface AuctionPlayer {
  id: string;
  lot: number;
  round: AuctionRound;
  pot: Pot;
  name: string;
  motherTeam: MotherTeamId;
  keyRtmTeam: TeamId | null;
}

export interface Sale {
  lot: number;
  playerId: string;
  winningTeam: TeamId;
  salePoints: number;
  rtmUsed: boolean;
}

export interface LiveBidState {
  currentBid: number;
  currentBidder: TeamId | null;
  rtmOpen: boolean;
}

export interface AuctionRecord {
  sales: Sale[];
  lastAllocatedTeamId: TeamId | null;
  live: LiveBidState;
}

export interface TeamStanding {
  id: TeamId;
  name: string;
  owner: string;
  startingPurse: number;
  spent: number;
  remaining: number;
  purchased: number;
  potCounts: Record<Pot, number>;
  round1PotCounts: Record<Pot, number>;
  motherTeamPurchases: number;
  rtmUsed: boolean;
  maxAffordableBid: number;
  reservedForRemainingSlots: number;
}

export interface Eligibility {
  ok: boolean;
  reasons: string[];
}

export interface AuctionView {
  record: AuctionRecord;
  standings: TeamStanding[];
  currentPlayer: AuctionPlayer | null;
  soldLots: Set<number>;
  remainingPlayers: AuctionPlayer[];
  isComplete: boolean;
  rtmEligible: boolean;
  rtmTeam: TeamId | null;
  nextValidBid: number | null;
  issues: string[];
}

export type EngineResult =
  { ok: true; record: AuctionRecord } | { ok: false; error: string };
