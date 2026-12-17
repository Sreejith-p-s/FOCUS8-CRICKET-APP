import { describe, expect, it } from "vitest";

import { AUCTION_PLAYERS } from "../catalog";
import {
  allocateNoBid,
  buildAuctionView,
  confirmSale,
  createAuctionRecord,
  declineRtm,
  evaluateEligibility,
  matchRtm,
  placeMinimumBid,
  undoLastSale,
} from "../engine";
import { isAllocationFeasible } from "../feasibility";
import { standingsFromSales } from "../derive";
import type { AuctionRecord, TeamId } from "../types";

function bidUntil(
  record: AuctionRecord,
  holder: TeamId,
  target: number,
): AuctionRecord {
  const rival: TeamId = holder === "SNCA" ? "FOCUS_8" : "SNCA";
  let current = record;
  let nextBidder: TeamId = rival;
  for (let step = 0; step < 80; step += 1) {
    const view = buildAuctionView(current);
    if (
      view.record.live.currentBid === target &&
      view.record.live.currentBidder === holder
    ) {
      return current;
    }
    const raised = placeMinimumBid(current, nextBidder);
    if (!raised.ok) {
      throw new Error(raised.error);
    }
    current = raised.record;
    nextBidder = nextBidder === holder ? rival : holder;
  }
  throw new Error(`Could not reach ${target}`);
}

describe("auction engine", () => {
  it("loads the official 45-player catalog", () => {
    expect(AUCTION_PLAYERS).toHaveLength(45);
    expect(new Set(AUCTION_PLAYERS.map((player) => player.id)).size).toBe(45);
  });

  it("sells the opening lot at base price", () => {
    let record = createAuctionRecord();
    const placed = placeMinimumBid(record, "SNCA");
    expect(placed.ok).toBe(true);
    if (!placed.ok) {
      return;
    }
    record = placed.record;
    const closed = confirmSale(record);
    expect(closed.ok).toBe(true);
    if (!closed.ok) {
      return;
    }
    expect(closed.record.live.rtmOpen).toBe(true);
    const matched = matchRtm(closed.record);
    expect(matched.ok).toBe(true);
    if (!matched.ok) {
      return;
    }
    const view = buildAuctionView(matched.record);
    expect(
      view.standings.find((team) => team.id === "XI_SHOTS_B")?.purchased,
    ).toBe(1);
    expect(view.standings.find((team) => team.id === "XI_SHOTS_B")?.spent).toBe(
      2000,
    );
    expect(view.currentPlayer?.lot).toBe(2);
  });

  it("blocks RTM at 25,000 and allows a sale to the highest bidder", () => {
    let record = createAuctionRecord();
    record = bidUntil(record, "SNCA", 25000);
    expect(buildAuctionView(record).rtmEligible).toBe(false);
    const closed = confirmSale(record);
    expect(closed.ok).toBe(true);
    if (!closed.ok) {
      return;
    }
    expect(closed.record.sales[0]?.winningTeam).toBe("SNCA");
    expect(closed.record.sales[0]?.rtmUsed).toBe(false);
    expect(closed.record.sales[0]?.salePoints).toBe(25000);
  });

  it("lets the original team decline RTM", () => {
    const record = createAuctionRecord();
    const placed = placeMinimumBid(record, "SNCA");
    expect(placed.ok).toBe(true);
    if (!placed.ok) {
      return;
    }
    const opened = confirmSale(placed.record);
    expect(opened.ok).toBe(true);
    if (!opened.ok) {
      return;
    }
    expect(opened.record.live.rtmOpen).toBe(true);
    const declined = declineRtm(opened.record);
    expect(declined.ok).toBe(true);
    if (!declined.ok) {
      return;
    }
    expect(declined.record.sales[0]?.winningTeam).toBe("SNCA");
    expect(declined.record.sales[0]?.rtmUsed).toBe(false);
  });

  it("undoes the last sale", () => {
    const record = createAuctionRecord();
    const placed = placeMinimumBid(record, "FOCUS_8");
    expect(placed.ok).toBe(true);
    if (!placed.ok) {
      return;
    }
    const opened = confirmSale(placed.record);
    expect(opened.ok).toBe(true);
    if (!opened.ok) {
      return;
    }
    const declined = declineRtm(opened.record);
    expect(declined.ok).toBe(true);
    if (!declined.ok) {
      return;
    }
    const undone = undoLastSale(declined.record);
    expect(undone.ok).toBe(true);
    if (!undone.ok) {
      return;
    }
    expect(undone.record.sales).toHaveLength(0);
  });

  it("allocates a no-bid lot at base price to a rotating eligible team", () => {
    const result = allocateNoBid(createAuctionRecord());
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.record.sales[0]?.salePoints).toBe(2000);
    expect(result.record.sales[0]?.winningTeam).toBe("SNCA");
  });

  it("rejects a bid that would leave too little purse for remaining slots", () => {
    const record = createAuctionRecord();
    const view = buildAuctionView(record);
    const eligibility = evaluateEligibility(view, "SNCA", 85_000, {
      asRtm: false,
    });
    expect(eligibility.ok).toBe(false);
    expect(eligibility.reasons.join(" ")).toMatch(/purse/i);
  });
});

describe("Rule 13 feasibility", () => {
  it("accepts the unsold official catalog", () => {
    expect(
      isAllocationFeasible(standingsFromSales([]), [...AUCTION_PLAYERS]),
    ).toBe(true);
  });

  it("rejects a remaining allocation that traps mother-team players", () => {
    const standings = standingsFromSales([]).map((team) => {
      if (team.id !== "SNCA") {
        return {
          ...team,
          purchased: 9,
          remaining: 0,
          maxAffordableBid: 0,
          potCounts: { A: 3, B: 3, C: 3 },
          round1PotCounts: { A: 2, B: 2, C: 2 },
        };
      }
      return {
        ...team,
        purchased: 8,
        motherTeamPurchases: 4,
        potCounts: { A: 2, B: 3, C: 3 },
        round1PotCounts: { A: 2, B: 2, C: 2 },
        remaining: 2000,
        maxAffordableBid: 2000,
      };
    });
    const leftover = AUCTION_PLAYERS.filter(
      (player) => player.name === "Lohith M",
    );
    expect(isAllocationFeasible(standings, leftover)).toBe(false);
  });
});
