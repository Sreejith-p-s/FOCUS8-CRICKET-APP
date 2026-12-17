import { highestValidBidAtOrBelow, maxAffordableBid } from "./bidding";
import { AUCTION_PLAYERS, playerById } from "./catalog";
import {
  BASE_PRICE,
  EMPTY_POT_COUNTS,
  SQUAD_PURCHASES,
  STARTING_PURSE,
  TEAM_META,
} from "./constants";
import type {
  AuctionPlayer,
  AuctionRecord,
  LiveBidState,
  Sale,
  TeamId,
  TeamStanding,
} from "./types";
import { BIDDING_TEAM_IDS } from "./types";

export function emptyLiveState(): LiveBidState {
  return {
    currentBid: 0,
    currentBidder: null,
    rtmOpen: false,
  };
}

export function createAuctionRecord(): AuctionRecord {
  return {
    sales: [],
    lastAllocatedTeamId: null,
    live: emptyLiveState(),
  };
}

export function standingsFromSales(sales: readonly Sale[]): TeamStanding[] {
  const spent: Record<TeamId, number> = {
    SNCA: 0,
    FOCUS_8: 0,
    NIGHTOWLS: 0,
    XI_SHOTS_A: 0,
    XI_SHOTS_B: 0,
  };
  const purchased: Record<TeamId, number> = {
    SNCA: 0,
    FOCUS_8: 0,
    NIGHTOWLS: 0,
    XI_SHOTS_A: 0,
    XI_SHOTS_B: 0,
  };
  const potCounts: Record<TeamId, Record<"A" | "B" | "C", number>> = {
    SNCA: { ...EMPTY_POT_COUNTS },
    FOCUS_8: { ...EMPTY_POT_COUNTS },
    NIGHTOWLS: { ...EMPTY_POT_COUNTS },
    XI_SHOTS_A: { ...EMPTY_POT_COUNTS },
    XI_SHOTS_B: { ...EMPTY_POT_COUNTS },
  };
  const round1PotCounts: Record<TeamId, Record<"A" | "B" | "C", number>> = {
    SNCA: { ...EMPTY_POT_COUNTS },
    FOCUS_8: { ...EMPTY_POT_COUNTS },
    NIGHTOWLS: { ...EMPTY_POT_COUNTS },
    XI_SHOTS_A: { ...EMPTY_POT_COUNTS },
    XI_SHOTS_B: { ...EMPTY_POT_COUNTS },
  };
  const motherTeamPurchases: Record<TeamId, number> = {
    SNCA: 0,
    FOCUS_8: 0,
    NIGHTOWLS: 0,
    XI_SHOTS_A: 0,
    XI_SHOTS_B: 0,
  };
  const rtmUsed: Record<TeamId, boolean> = {
    SNCA: false,
    FOCUS_8: false,
    NIGHTOWLS: false,
    XI_SHOTS_A: false,
    XI_SHOTS_B: false,
  };

  for (const sale of sales) {
    const player = playerById(sale.playerId);
    const teamId = sale.winningTeam;
    spent[teamId] += sale.salePoints;
    purchased[teamId] += 1;
    const pots = potCounts[teamId];
    if (pots) {
      pots[player.pot] += 1;
    }
    if (player.round === 1) {
      const r1 = round1PotCounts[teamId];
      if (r1) {
        r1[player.pot] += 1;
      }
    }
    if (player.motherTeam === teamId) {
      motherTeamPurchases[teamId] += 1;
    }
    if (sale.rtmUsed) {
      rtmUsed[teamId] = true;
    }
  }

  return BIDDING_TEAM_IDS.map((id) => {
    const remaining = STARTING_PURSE - (spent[id] ?? 0);
    const bought = purchased[id] ?? 0;
    const affordable = maxAffordableBid(remaining, bought);
    return {
      id,
      name: TEAM_META[id].name,
      owner: TEAM_META[id].owner,
      startingPurse: STARTING_PURSE,
      spent: spent[id] ?? 0,
      remaining,
      purchased: bought,
      potCounts: { ...(potCounts[id] ?? EMPTY_POT_COUNTS) },
      round1PotCounts: { ...(round1PotCounts[id] ?? EMPTY_POT_COUNTS) },
      motherTeamPurchases: motherTeamPurchases[id] ?? 0,
      rtmUsed: rtmUsed[id] ?? false,
      maxAffordableBid: affordable,
      reservedForRemainingSlots:
        BASE_PRICE * Math.max(0, SQUAD_PURCHASES - bought),
    };
  });
}

export function soldLotSet(sales: readonly Sale[]): Set<number> {
  return new Set(sales.map((sale) => sale.lot));
}

export function remainingPlayers(sales: readonly Sale[]): AuctionPlayer[] {
  const sold = soldLotSet(sales);
  return AUCTION_PLAYERS.filter((player) => !sold.has(player.lot));
}

export function currentPlayer(sales: readonly Sale[]): AuctionPlayer | null {
  const remaining = remainingPlayers(sales);
  return remaining[0] ?? null;
}

export function standingById(
  standings: readonly TeamStanding[],
  teamId: TeamId,
): TeamStanding {
  const team = standings.find((item) => item.id === teamId);
  if (!team) {
    throw new Error(`Unknown team ${teamId}`);
  }
  return team;
}

export function nextTeamAfter(
  lastTeamId: TeamId | null,
  eligible: readonly TeamId[],
): TeamId | null {
  if (eligible.length === 0) {
    return null;
  }
  if (lastTeamId === null) {
    return eligible[0] ?? null;
  }
  const start = BIDDING_TEAM_IDS.indexOf(lastTeamId);
  for (let offset = 1; offset <= BIDDING_TEAM_IDS.length; offset += 1) {
    const candidate =
      BIDDING_TEAM_IDS[(start + offset) % BIDDING_TEAM_IDS.length];
    if (candidate && eligible.includes(candidate)) {
      return candidate;
    }
  }
  return eligible[0] ?? null;
}

export function highestBidForTeam(
  liveBid: number,
  remainingPurse: number,
  purchased: number,
): number | null {
  return highestValidBidAtOrBelow(
    liveBid,
    maxAffordableBid(remainingPurse, purchased),
  );
}
