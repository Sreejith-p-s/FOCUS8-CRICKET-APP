import { randomBytes } from "crypto";

export function generateMatchCode(
  teamAShort = "TMA",
  teamBShort = "TMB",
): string {
  const date = new Date();
  const year = date.getUTCFullYear();
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `${clean(teamAShort)}-${clean(teamBShort)}-${year}-${suffix}`;
}

function clean(value: string): string {
  return value
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, "X");
}
