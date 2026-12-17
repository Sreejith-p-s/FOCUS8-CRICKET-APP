import { isValidBidAmount, nextValidBid } from "./bidding";
import { AUCTION_PLAYERS } from "./catalog";
import {
  BASE_PRICE,
  FINAL_POT_MAX,
  FINAL_POT_MIN,
  MOTHER_TEAM_LIMIT,
  ROUND_1_PER_POT,
  RTM_MAX_EXCLUSIVE,
  SQUAD_PURCHASES,
  STARTING_PURSE,
} from "./constants";
import {
  createAuctionRecord,
  currentPlayer,
  emptyLiveState,
  remainingPlayers,
  soldLotSet,
  standingById,
  standingsFromSales,
  nextTeamAfter,
} from "./derive";
import { applyHypotheticalPurchase, isAllocationFeasible } from "./feasibility";
import type {
  AuctionPlayer,
  AuctionRecord,
  AuctionView,
  Eligibility,
  EngineResult,
  Sale,
  TeamId,
  TeamStanding,
} from "./types";

function withLiveReset(record: AuctionRecord): AuctionRecord {
  return {
    ...record,
    live: emptyLiveState(),
  };
}

export function rtmTeamFor(
  player: AuctionPlayer,
  standings: readonly TeamStanding[],
  currentBidder: TeamId | null,
  currentBid: number,
): TeamId | null {
  if (player.keyRtmTeam === null) {
    return null;
  }
  if (currentBidder === null || currentBid <= 0) {
    return null;
  }
  if (currentBidder === player.keyRtmTeam) {
    return null;
  }
  if (currentBid >= RTM_MAX_EXCLUSIVE) {
    return null;
  }
  const original = standingById(standings, player.keyRtmTeam);
  if (original.rtmUsed) {
    return null;
  }
  return player.keyRtmTeam;
}

function quotaReasons(team: TeamStanding, player: AuctionPlayer): string[] {
  const reasons: string[] = [];
  if (team.purchased >= SQUAD_PURCHASES) {
    reasons.push("Squad already has 9 auction purchases");
  }
  if (
    player.round === 1 &&
    team.round1PotCounts[player.pot] >= ROUND_1_PER_POT
  ) {
    reasons.push(`Round 1 pot ${player.pot} quota is already 2`);
  }
  if (player.round === 2) {
    const round1Total =
      team.round1PotCounts.A + team.round1PotCounts.B + team.round1PotCounts.C;
    const round2Bought = team.purchased - round1Total;
    if (round2Bought >= 3) {
      reasons.push("Round 2 quota of 3 purchases is already filled");
    }
  }
  if (team.potCounts[player.pot] >= FINAL_POT_MAX) {
    reasons.push(`Pot ${player.pot} would exceed the 5-player maximum`);
  }
  if (
    player.motherTeam === team.id &&
    team.motherTeamPurchases >= MOTHER_TEAM_LIMIT
  ) {
    reasons.push("Mother-team limit of 4 purchased players would be exceeded");
  }
  return reasons;
}

export function evaluateEligibility(
  view: AuctionView,
  teamId: TeamId,
  amount: number,
  options: { asRtm: boolean; committingSale?: boolean },
): Eligibility {
  const reasons: string[] = [];
  const player = view.currentPlayer;
  if (!player) {
    return { ok: false, reasons: ["No player is on the block"] };
  }
  const team = standingById(view.standings, teamId);
  reasons.push(...quotaReasons(team, player));
  if (amount > team.maxAffordableBid) {
    reasons.push("Bid leaves too little purse for remaining squad slots");
  }
  if (amount > team.remaining) {
    reasons.push("Bid exceeds remaining purse");
  }
  if (!options.asRtm) {
    if (view.record.live.rtmOpen && !options.committingSale) {
      reasons.push("Waiting for the RTM decision");
    }
    if (
      !options.committingSale &&
      !isValidBidAmount(view.record.live.currentBid, amount)
    ) {
      reasons.push("Bid is not a valid increment from the current bid");
    }
    if (
      !options.committingSale &&
      view.record.live.currentBidder === teamId &&
      view.record.live.currentBid > 0
    ) {
      reasons.push("This team already holds the current bid");
    }
  } else if (amount !== view.record.live.currentBid) {
    reasons.push("RTM must match the current sale price");
  }
  const hypothetical = applyHypotheticalPurchase(
    view.standings,
    player,
    teamId,
    amount,
  );
  const leftover = remainingPlayers(view.record.sales).filter(
    (item) => item.lot !== player.lot,
  );
  if (!isAllocationFeasible(hypothetical, leftover)) {
    reasons.push(
      "Rule 13: this sale would make a complete squad allocation impossible",
    );
  }
  return { ok: reasons.length === 0, reasons };
}

export function buildAuctionView(record: AuctionRecord): AuctionView {
  const standings = standingsFromSales(record.sales);
  const player = currentPlayer(record.sales);
  const soldLots = soldLotSet(record.sales);
  const leftover = remainingPlayers(record.sales);
  const rtmTeam =
    player === null
      ? null
      : rtmTeamFor(
          player,
          standings,
          record.live.currentBidder,
          record.live.currentBid,
        );
  const issues: string[] = [];
  if (record.sales.length > AUCTION_PLAYERS.length) {
    issues.push("More sales than catalog lots");
  }
  const duplicateLots = record.sales.map((sale) => sale.lot);
  if (new Set(duplicateLots).size !== duplicateLots.length) {
    issues.push("A lot was sold more than once");
  }
  return {
    record,
    standings,
    currentPlayer: player,
    soldLots,
    remainingPlayers: leftover,
    isComplete: leftover.length === 0,
    rtmEligible: rtmTeam !== null,
    rtmTeam,
    nextValidBid: player === null ? null : nextValidBid(record.live.currentBid),
    issues,
  };
}

export function placeBid(
  record: AuctionRecord,
  teamId: TeamId,
  amount: number,
): EngineResult {
  const view = buildAuctionView(record);
  const eligibility = evaluateEligibility(view, teamId, amount, {
    asRtm: false,
  });
  if (!eligibility.ok) {
    return { ok: false, error: eligibility.reasons[0] ?? "Bid is not allowed" };
  }
  return {
    ok: true,
    record: {
      ...record,
      live: {
        currentBid: amount,
        currentBidder: teamId,
        rtmOpen: false,
      },
    },
  };
}

export function placeMinimumBid(
  record: AuctionRecord,
  teamId: TeamId,
): EngineResult {
  const view = buildAuctionView(record);
  if (view.nextValidBid === null) {
    return { ok: false, error: "No player is on the block" };
  }
  return placeBid(record, teamId, view.nextValidBid);
}

export function openRtmWindow(record: AuctionRecord): EngineResult {
  const view = buildAuctionView(record);
  if (view.currentPlayer === null || view.record.live.currentBidder === null) {
    return { ok: false, error: "There is no live bid to close" };
  }
  if (!view.rtmEligible || view.rtmTeam === null) {
    return { ok: false, error: "This lot is not RTM-eligible" };
  }
  return {
    ok: true,
    record: {
      ...record,
      live: { ...record.live, rtmOpen: true },
    },
  };
}

function commitSale(
  record: AuctionRecord,
  winningTeam: TeamId,
  salePoints: number,
  rtmUsed: boolean,
): EngineResult {
  const view = buildAuctionView(record);
  const player = view.currentPlayer;
  if (!player) {
    return { ok: false, error: "No player is on the block" };
  }
  const eligibility = evaluateEligibility(view, winningTeam, salePoints, {
    asRtm: rtmUsed,
    committingSale: true,
  });
  if (!eligibility.ok) {
    return {
      ok: false,
      error: eligibility.reasons[0] ?? "Sale is not allowed",
    };
  }
  const sale: Sale = {
    lot: player.lot,
    playerId: player.id,
    winningTeam,
    salePoints,
    rtmUsed,
  };
  return {
    ok: true,
    record: withLiveReset({
      sales: [...record.sales, sale],
      lastAllocatedTeamId: winningTeam,
      live: emptyLiveState(),
    }),
  };
}

export function confirmSale(record: AuctionRecord): EngineResult {
  const view = buildAuctionView(record);
  if (view.currentPlayer === null) {
    return { ok: false, error: "No player is on the block" };
  }
  if (
    record.live.currentBidder === null ||
    record.live.currentBid < BASE_PRICE
  ) {
    return {
      ok: false,
      error: "A valid bid is required before the sale can close",
    };
  }
  if (view.rtmEligible && !record.live.rtmOpen) {
    return openRtmWindow(record);
  }
  if (record.live.rtmOpen) {
    return { ok: false, error: "Resolve the RTM decision before confirming" };
  }
  return commitSale(
    record,
    record.live.currentBidder,
    record.live.currentBid,
    false,
  );
}

export function matchRtm(record: AuctionRecord): EngineResult {
  const view = buildAuctionView(record);
  if (!record.live.rtmOpen || view.rtmTeam === null) {
    return { ok: false, error: "No RTM window is open" };
  }
  return commitSale(record, view.rtmTeam, record.live.currentBid, true);
}

export function declineRtm(record: AuctionRecord): EngineResult {
  const view = buildAuctionView(record);
  if (!record.live.rtmOpen || record.live.currentBidder === null) {
    return { ok: false, error: "No RTM window is open" };
  }
  if (view.rtmTeam === null) {
    return { ok: false, error: "This lot is not RTM-eligible" };
  }
  return commitSale(
    record,
    record.live.currentBidder,
    record.live.currentBid,
    false,
  );
}

export function allocateNoBid(record: AuctionRecord): EngineResult {
  const view = buildAuctionView(record);
  const player = view.currentPlayer;
  if (!player) {
    return { ok: false, error: "No player is on the block" };
  }
  if (record.live.currentBidder !== null) {
    return { ok: false, error: "A live bid is already on the board" };
  }
  const eligible = view.standings
    .filter(
      (team) =>
        evaluateEligibility(
          {
            ...view,
            record: {
              ...record,
              live: { currentBid: 0, currentBidder: null, rtmOpen: false },
            },
          },
          team.id,
          BASE_PRICE,
          { asRtm: false },
        ).ok,
    )
    .map((team) => team.id);
  const winner = nextTeamAfter(record.lastAllocatedTeamId, eligible);
  if (winner === null) {
    return {
      ok: false,
      error:
        "No eligible team can take this player at base price under Rule 13",
    };
  }
  return commitSale(record, winner, BASE_PRICE, false);
}

export function undoLastSale(record: AuctionRecord): EngineResult {
  if (record.sales.length === 0) {
    return { ok: false, error: "There is no sale to undo" };
  }
  const sales = record.sales.slice(0, -1);
  const last = sales[sales.length - 1];
  return {
    ok: true,
    record: {
      sales,
      lastAllocatedTeamId: last?.winningTeam ?? null,
      live: emptyLiveState(),
    },
  };
}

export function clearLiveBid(record: AuctionRecord): AuctionRecord {
  return withLiveReset(record);
}

export function resetAuction(): AuctionRecord {
  return createAuctionRecord();
}

export function completionChecklist(view: AuctionView): string[] {
  const problems: string[] = [];
  if (view.remainingPlayers.length !== 0) {
    problems.push("Not every catalog player has been sold");
  }
  for (const team of view.standings) {
    if (team.purchased !== SQUAD_PURCHASES) {
      problems.push(`${team.name} does not have 9 purchases`);
    }
    if (team.spent > STARTING_PURSE) {
      problems.push(`${team.name} spent more than 1,00,000`);
    }
    for (const pot of ["A", "B", "C"] as const) {
      if (team.round1PotCounts[pot] !== ROUND_1_PER_POT) {
        problems.push(
          `${team.name} did not buy 2 Round 1 players from pot ${pot}`,
        );
      }
      if (
        team.potCounts[pot] < FINAL_POT_MIN ||
        team.potCounts[pot] > FINAL_POT_MAX
      ) {
        problems.push(`${team.name} pot ${pot} is outside 2–5`);
      }
    }
    if (team.motherTeamPurchases > MOTHER_TEAM_LIMIT) {
      problems.push(`${team.name} exceeded the mother-team limit`);
    }
  }
  const rtmCounts = view.record.sales.filter((sale) => sale.rtmUsed);
  const rtmTeams = new Set(rtmCounts.map((sale) => sale.winningTeam));
  if (rtmTeams.size !== rtmCounts.length) {
    problems.push("A team used more than one RTM");
  }
  return problems;
}

export { createAuctionRecord };
