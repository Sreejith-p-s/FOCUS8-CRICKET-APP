import { describe, expect, it } from "vitest";

import {
  highestValidBidAtOrBelow,
  isValidBidAmount,
  maxAffordableBid,
  minimumIncrease,
  nextValidBid,
} from "../bidding";

describe("bidding ladder", () => {
  it("opens at base price and follows official increments", () => {
    expect(nextValidBid(0)).toBe(2000);
    expect(nextValidBid(2000)).toBe(3000);
    expect(nextValidBid(9000)).toBe(10000);
    expect(nextValidBid(10000)).toBe(12000);
    expect(nextValidBid(18000)).toBe(20000);
    expect(nextValidBid(20000)).toBe(22500);
    expect(nextValidBid(22500)).toBe(25000);
    expect(nextValidBid(30000)).toBe(35000);
    expect(minimumIncrease(22500)).toBe(2500);
  });

  it("rejects amounts that skip the increment ladder", () => {
    expect(isValidBidAmount(0, 2000)).toBe(true);
    expect(isValidBidAmount(0, 3000)).toBe(false);
    expect(isValidBidAmount(9000, 10000)).toBe(true);
    expect(isValidBidAmount(9000, 11000)).toBe(false);
    expect(isValidBidAmount(22500, 25000)).toBe(true);
  });

  it("reserves 2,000 for every remaining squad slot", () => {
    expect(maxAffordableBid(100_000, 0)).toBe(84_000);
    expect(maxAffordableBid(20_000, 8)).toBe(20_000);
    expect(highestValidBidAtOrBelow(18000, 19000)).toBeNull();
    expect(highestValidBidAtOrBelow(18000, 20000)).toBe(20000);
  });
});
