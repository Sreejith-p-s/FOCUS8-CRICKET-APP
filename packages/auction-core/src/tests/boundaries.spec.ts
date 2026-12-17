import { describe, expect, it } from "vitest";

import { maxAffordableBid, nextValidBid } from "../bidding";
import { formatPoints } from "../format";
import {
  BASE_PRICE,
  MOTHER_TEAM_LIMIT,
  RTM_MAX_EXCLUSIVE,
  SQUAD_PURCHASES,
  STARTING_PURSE,
} from "../constants";
import {
  allocateNoBid,
  buildAuctionView,
  clearLiveBid,
  completionChecklist,
  confirmSale,
  createAuctionRecord,
  evaluateEligibility,
  placeBid,
  placeMinimumBid,
  resetAuction,
} from "../engine";
import type { AuctionRecord, TeamId } from "../types";

describe("Auction rule boundaries (exact limit, below, above, unchanged on reject)", () => {
  it("enforces exact purse reserve limit, allows exact limit, rejects just above, and keeps purse/roster unchanged", () => {
    const emptyRecord = createAuctionRecord();
    const exactLimit = STARTING_PURSE - (SQUAD_PURCHASES - 1) * BASE_PRICE;
    expect(maxAffordableBid(STARTING_PURSE, 0)).toBe(exactLimit);

    const view = buildAuctionView(emptyRecord);
    expect(
      evaluateEligibility(view, "SNCA", exactLimit - 1, {
        asRtm: false,
        committingSale: true,
      }).ok,
    ).toBe(true);
    expect(
      evaluateEligibility(view, "SNCA", exactLimit, {
        asRtm: false,
        committingSale: true,
      }).ok,
    ).toBe(true);
    expect(
      evaluateEligibility(view, "SNCA", exactLimit + 1, {
        asRtm: false,
        committingSale: true,
      }).ok,
    ).toBe(false);

    const recAt75k: AuctionRecord = {
      ...emptyRecord,
      live: { currentBid: 75_000, currentBidder: "FOCUS_8", rtmOpen: false },
    };
    const at80k = placeBid(recAt75k, "SNCA", 80_000);
    expect(at80k.ok).toBe(true);

    const recAt80k: AuctionRecord = {
      ...emptyRecord,
      live: { currentBid: 80_000, currentBidder: "FOCUS_8", rtmOpen: false },
    };
    const aboveLimit = placeBid(recAt80k, "SNCA", 85_000);
    expect(aboveLimit.ok).toBe(false);

    const viewAfterReject = buildAuctionView(recAt80k);
    const sncaAfter = viewAfterReject.standings.find((t) => t.id === "SNCA");
    expect(sncaAfter?.spent).toBe(0);
    expect(sncaAfter?.remaining).toBe(STARTING_PURSE);
    expect(sncaAfter?.purchased).toBe(0);
    expect(viewAfterReject.record.sales).toHaveLength(0);
    expect(viewAfterReject.record.live.currentBid).toBe(80_000);
    expect(viewAfterReject.record.live.currentBidder).toBe("FOCUS_8");
  });

  it("tests RTM boundary just below and at exact RTM_MAX_EXCLUSIVE", () => {
    let record = createAuctionRecord();
    let rival: "SNCA" | "FOCUS_8" = "SNCA";
    while (record.live.currentBid < 22_500) {
      const next = nextValidBid(record.live.currentBid);
      const placed = placeMinimumBid(record, rival);
      expect(placed.ok).toBe(true);
      if (!placed.ok) return;
      record = placed.record;
      rival = rival === "SNCA" ? "FOCUS_8" : "SNCA";
      if (next >= 22_500) break;
    }

    expect(buildAuctionView(record).record.live.currentBid).toBe(22_500);
    expect(buildAuctionView(record).rtmEligible).toBe(true);

    const atExactCap = placeMinimumBid(record, rival);
    expect(atExactCap.ok).toBe(true);
    if (!atExactCap.ok) return;
    expect(atExactCap.record.live.currentBid).toBe(RTM_MAX_EXCLUSIVE);
    expect(buildAuctionView(atExactCap.record).rtmEligible).toBe(false);
  });

  it("allows 4th mother-team purchase (exact limit = 4), rejects 5th, and keeps purse/roster unchanged", () => {
    const targetLots = new Set([10, 26, 27, 31]);
    const otherTeams: TeamId[] = [
      "FOCUS_8",
      "NIGHTOWLS",
      "XI_SHOTS_A",
      "XI_SHOTS_B",
    ];
    const allOrder: TeamId[] = [
      "FOCUS_8",
      "NIGHTOWLS",
      "XI_SHOTS_A",
      "XI_SHOTS_B",
      "SNCA",
    ];
    let record = createAuctionRecord();

    for (let i = 0; i < 30; i += 1) {
      const view = buildAuctionView(record);
      const lot = view.currentPlayer!;
      const winner = targetLots.has(lot.lot)
        ? "SNCA"
        : allOrder.find(
            (team) =>
              !(team === "SNCA" && lot.motherTeam === "SNCA") &&
              evaluateEligibility(view, team, BASE_PRICE, { asRtm: false }).ok,
          )!;
      record = {
        ...record,
        lastAllocatedTeamId: winner,
        sales: [
          ...record.sales,
          {
            lot: lot.lot,
            playerId: lot.id,
            winningTeam: winner,
            salePoints: BASE_PRICE,
            rtmUsed: false,
          },
        ],
      };
    }

    const fourthView = buildAuctionView(record);
    expect(fourthView.currentPlayer?.lot).toBe(31);
    expect(fourthView.currentPlayer?.motherTeam).toBe("SNCA");
    expect(
      evaluateEligibility(fourthView, "SNCA", BASE_PRICE, { asRtm: false }).ok,
    ).toBe(true);

    for (let i = 31; i <= 35; i += 1) {
      const view = buildAuctionView(record);
      const lot = view.currentPlayer!;
      const winner =
        lot.lot === 31
          ? "SNCA"
          : otherTeams.find(
              (team) =>
                evaluateEligibility(view, team, BASE_PRICE, { asRtm: false })
                  .ok,
            )!;
      record = {
        ...record,
        lastAllocatedTeamId: winner,
        sales: [
          ...record.sales,
          {
            lot: lot.lot,
            playerId: lot.id,
            winningTeam: winner,
            salePoints: BASE_PRICE,
            rtmUsed: false,
          },
        ],
      };
    }

    const viewBefore = buildAuctionView(record);
    expect(viewBefore.currentPlayer?.lot).toBe(36);
    expect(viewBefore.currentPlayer?.motherTeam).toBe("SNCA");
    const standingBefore = viewBefore.standings.find((t) => t.id === "SNCA");
    expect(standingBefore?.motherTeamPurchases).toBe(MOTHER_TEAM_LIMIT);

    const eligibility = evaluateEligibility(viewBefore, "SNCA", BASE_PRICE, {
      asRtm: false,
    });
    expect(eligibility.ok).toBe(false);
    expect(eligibility.reasons.join(" ")).toMatch(/Mother-team limit/i);

    const rejected = placeMinimumBid(record, "SNCA");
    expect(rejected.ok).toBe(false);

    const standingAfter = buildAuctionView(record).standings.find(
      (t) => t.id === "SNCA",
    );
    expect(standingAfter?.purchased).toBe(standingBefore?.purchased);
    expect(standingAfter?.spent).toBe(standingBefore?.spent);

    const eligibleRival = otherTeams.find(
      (team) =>
        evaluateEligibility(viewBefore, team, BASE_PRICE, { asRtm: false }).ok,
    );
    expect(eligibleRival).toBeDefined();
    if (!eligibleRival) return;

    const rivalBid = placeMinimumBid(record, eligibleRival);
    expect(rivalBid.ok).toBe(true);
    if (!rivalBid.ok) return;
    const confirmed = confirmSale(rivalBid.record);
    expect(confirmed.ok).toBe(true);
  });

  it("formats Indian points, resets live bid/auction, and validates full 45-player completionChecklist", () => {
    expect(formatPoints(100_000)).toBe("1,00,000");

    let record = createAuctionRecord();
    const bid = placeMinimumBid(record, "SNCA");
    expect(bid.ok).toBe(true);
    if (!bid.ok) return;
    const cleared = clearLiveBid(bid.record);
    expect(cleared.live.currentBid).toBe(0);
    expect(resetAuction()).toEqual(createAuctionRecord());

    expect(
      completionChecklist(buildAuctionView(record)).length,
    ).toBeGreaterThan(0);

    for (let i = 0; i < 45; i += 1) {
      const next = allocateNoBid(record);
      expect(next.ok).toBe(true);
      if (!next.ok) return;
      record = next.record;
    }

    const finalView = buildAuctionView(record);
    expect(finalView.isComplete).toBe(true);
    expect(completionChecklist(finalView)).toEqual([]);
  });
});
