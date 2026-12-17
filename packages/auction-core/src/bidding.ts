import { BASE_PRICE, SQUAD_PURCHASES } from "./constants";

export function minimumIncrease(currentBid: number): number {
  if (currentBid < 10_000) {
    return 1_000;
  }
  if (currentBid < 20_000) {
    return 2_000;
  }
  if (currentBid < 30_000) {
    return 2_500;
  }
  return 5_000;
}

export function nextValidBid(currentBid: number): number {
  if (currentBid <= 0) {
    return BASE_PRICE;
  }
  return currentBid + minimumIncrease(currentBid);
}

export function isValidBidAmount(currentBid: number, amount: number): boolean {
  if (!Number.isInteger(amount) || amount <= 0) {
    return false;
  }
  if (currentBid <= 0) {
    return amount === BASE_PRICE;
  }
  if (amount < nextValidBid(currentBid)) {
    return false;
  }
  let cursor = currentBid;
  while (cursor < amount) {
    cursor = nextValidBid(cursor);
  }
  return cursor === amount;
}

export function highestValidBidAtOrBelow(
  currentBid: number,
  ceiling: number,
): number | null {
  if (ceiling < BASE_PRICE) {
    return null;
  }
  if (currentBid <= 0) {
    return ceiling >= BASE_PRICE ? BASE_PRICE : null;
  }
  const minimum = nextValidBid(currentBid);
  if (minimum > ceiling) {
    return null;
  }
  let bid = minimum;
  let next = nextValidBid(bid);
  while (next <= ceiling) {
    bid = next;
    next = nextValidBid(bid);
  }
  return bid;
}

export function maxAffordableBid(
  remainingPurse: number,
  purchased: number,
): number {
  const slotsAfterThisPurchase = SQUAD_PURCHASES - purchased - 1;
  return remainingPurse - BASE_PRICE * Math.max(0, slotsAfterThisPurchase);
}
