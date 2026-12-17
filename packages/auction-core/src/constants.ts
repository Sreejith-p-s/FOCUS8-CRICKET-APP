import type { MotherTeamId, Pot, TeamId } from "./types";

export const STARTING_PURSE = 100_000;
export const BASE_PRICE = 2_000;
export const SQUAD_PURCHASES = 9;
export const MOTHER_TEAM_LIMIT = 4;
export const RTM_MAX_EXCLUSIVE = 25_000;
export const ROUND_1_PER_POT = 2;
export const ROUND_2_PURCHASES = 3;
export const FINAL_POT_MIN = 2;
export const FINAL_POT_MAX = 5;
export const COUNTDOWN_SECONDS = 5;

export const POTS: readonly Pot[] = ["A", "B", "C"];

export const TEAM_META: Record<
  TeamId,
  { name: string; owner: string; color: string }
> = {
  SNCA: { name: "SNCA", owner: "Ajay Kumar S", color: "#1d4ed8" },
  FOCUS_8: { name: "FOCUS 8", owner: "Mahesh Patil", color: "#0f8b5f" },
  NIGHTOWLS: {
    name: "Nightowls",
    owner: "Swapnil Nanivadekar",
    color: "#6d28d9",
  },
  XI_SHOTS_A: { name: "XI Shots A", owner: "Rathish V", color: "#b45309" },
  XI_SHOTS_B: { name: "XI Shots B", owner: "Abhilash KV", color: "#be123c" },
};

export const MOTHER_TEAM_LABEL: Record<MotherTeamId, string> = {
  SNCA: "SNCA",
  FOCUS_8: "FOCUS 8",
  NIGHTOWLS: "Nightowls",
  XI_SHOTS_A: "XI Shots A",
  XI_SHOTS_B: "XI Shots B",
  KINGS_CLUB: "Kings Club",
};

export const EMPTY_POT_COUNTS: Record<Pot, number> = { A: 0, B: 0, C: 0 };
