import type { AuctionPlayer, MotherTeamId, TeamId } from "./types";

function player(
  lot: number,
  round: 1 | 2,
  pot: "A" | "B" | "C",
  name: string,
  motherTeam: MotherTeamId,
  keyRtmTeam: TeamId | null,
): AuctionPlayer {
  return {
    id: `lot-${String(lot).padStart(2, "0")}`,
    lot,
    round,
    pot,
    name,
    motherTeam,
    keyRtmTeam,
  };
}

export const AUCTION_PLAYERS: readonly AuctionPlayer[] = [
  player(1, 1, "A", "Ravi Sharma", "XI_SHOTS_B", "XI_SHOTS_B"),
  player(2, 1, "A", "Rakshith AN", "FOCUS_8", "FOCUS_8"),
  player(3, 1, "A", "Sonu Kumar M", "XI_SHOTS_A", "XI_SHOTS_A"),
  player(4, 1, "A", "Mallik Arjun", "NIGHTOWLS", null),
  player(5, 1, "A", "Nikhil S Bharadwaj", "FOCUS_8", null),
  player(6, 1, "A", "Preetham M", "NIGHTOWLS", null),
  player(7, 1, "A", "Arjun PC", "FOCUS_8", null),
  player(8, 1, "A", "Shakir M.A", "KINGS_CLUB", null),
  player(9, 1, "A", "Gautam Suryavamshi", "XI_SHOTS_B", null),
  player(10, 1, "A", "Srinidhi R (Nidhi)", "SNCA", null),
  player(11, 1, "B", "Sumit Joshi", "NIGHTOWLS", "NIGHTOWLS"),
  player(12, 1, "B", "Vishnu Gowda", "FOCUS_8", "FOCUS_8"),
  player(13, 1, "B", "Darshan Kumar N", "XI_SHOTS_A", "XI_SHOTS_A"),
  player(14, 1, "B", "Priscil", "NIGHTOWLS", null),
  player(15, 1, "B", "Suhail CA", "KINGS_CLUB", null),
  player(16, 1, "B", "Yashwin C", "FOCUS_8", null),
  player(17, 1, "B", "Ankit Kumar", "NIGHTOWLS", null),
  player(18, 1, "B", "Jaydev Kumar Sharma J", "XI_SHOTS_A", null),
  player(19, 1, "B", "Abheek S", "XI_SHOTS_A", null),
  player(20, 1, "B", "Shine Lenin", "KINGS_CLUB", null),
  player(21, 1, "C", "Rakesh G", "XI_SHOTS_A", "XI_SHOTS_A"),
  player(22, 1, "C", "Akhil P G", "XI_SHOTS_B", "XI_SHOTS_B"),
  player(23, 1, "C", "Bharath Singh", "FOCUS_8", "FOCUS_8"),
  player(24, 1, "C", "Hashitha Shamal", "NIGHTOWLS", null),
  player(25, 1, "C", "Faris V", "KINGS_CLUB", null),
  player(26, 1, "C", "Rohith E C", "SNCA", null),
  player(27, 1, "C", "Ashwin M", "SNCA", null),
  player(28, 1, "C", "Sanju", "KINGS_CLUB", null),
  player(29, 1, "C", "Sreejith PS", "FOCUS_8", null),
  player(30, 1, "C", "Murali", "SNCA", null),
  player(31, 2, "A", "K R Chetan Raj", "SNCA", "SNCA"),
  player(32, 2, "A", "Shaheed", "NIGHTOWLS", "NIGHTOWLS"),
  player(33, 2, "A", "Nisam", "KINGS_CLUB", null),
  player(34, 2, "A", "Yeshwanth", "FOCUS_8", null),
  player(35, 2, "A", "Nagarjun", "FOCUS_8", null),
  player(36, 2, "B", "Tejas S", "SNCA", "SNCA"),
  player(37, 2, "B", "Sharath", "XI_SHOTS_B", "XI_SHOTS_B"),
  player(38, 2, "B", "Shoaib Khan", "SNCA", null),
  player(39, 2, "B", "Ubaid", "KINGS_CLUB", null),
  player(40, 2, "B", "Sreejith K", "XI_SHOTS_B", null),
  player(41, 2, "C", "Lohith M", "SNCA", "SNCA"),
  player(42, 2, "C", "Basheer (Bilal)", "NIGHTOWLS", "NIGHTOWLS"),
  player(43, 2, "C", "Saurabh Bhat", "FOCUS_8", null),
  player(44, 2, "C", "Harshavarshan T", "SNCA", null),
  player(45, 2, "C", "Akhil K", "XI_SHOTS_B", null),
];

export function playerByLot(lot: number): AuctionPlayer {
  const found = AUCTION_PLAYERS.find((item) => item.lot === lot);
  if (!found) {
    throw new Error(`Unknown lot ${lot}`);
  }
  return found;
}

export function playerById(id: string): AuctionPlayer {
  const found = AUCTION_PLAYERS.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Unknown player ${id}`);
  }
  return found;
}
