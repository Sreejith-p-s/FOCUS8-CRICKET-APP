import {
  FINAL_POT_MAX,
  MOTHER_TEAM_LIMIT,
  POTS,
  ROUND_1_PER_POT,
  ROUND_2_PURCHASES,
  SQUAD_PURCHASES,
} from "./constants";
import type {
  AuctionPlayer,
  MotherTeamId,
  Pot,
  TeamId,
  TeamStanding,
} from "./types";
import { BIDDING_TEAM_IDS } from "./types";

const EXACT_SEARCH_LIMIT = 16;

interface TeamNeed {
  id: TeamId;
  slots: number;
  r1Need: Record<Pot, number>;
  r2Need: number;
  potRoom: Record<Pot, number>;
  motherRoom: number;
}

function cloneNeeds(needs: TeamNeed[]): TeamNeed[] {
  return needs.map((team) => ({
    id: team.id,
    slots: team.slots,
    r1Need: { ...team.r1Need },
    r2Need: team.r2Need,
    potRoom: { ...team.potRoom },
    motherRoom: team.motherRoom,
  }));
}

export function isBiddingTeamId(value: MotherTeamId): value is TeamId {
  return BIDDING_TEAM_IDS.includes(value as TeamId);
}

export function teamNeedsFromStandings(
  standings: readonly TeamStanding[],
): TeamNeed[] {
  return standings.map((team) => ({
    id: team.id,
    slots: SQUAD_PURCHASES - team.purchased,
    r1Need: {
      A: Math.max(0, ROUND_1_PER_POT - team.round1PotCounts.A),
      B: Math.max(0, ROUND_1_PER_POT - team.round1PotCounts.B),
      C: Math.max(0, ROUND_1_PER_POT - team.round1PotCounts.C),
    },
    r2Need: Math.max(
      0,
      ROUND_2_PURCHASES -
        (team.purchased -
          team.round1PotCounts.A -
          team.round1PotCounts.B -
          team.round1PotCounts.C),
    ),
    potRoom: {
      A: FINAL_POT_MAX - team.potCounts.A,
      B: FINAL_POT_MAX - team.potCounts.B,
      C: FINAL_POT_MAX - team.potCounts.C,
    },
    motherRoom: MOTHER_TEAM_LIMIT - team.motherTeamPurchases,
  }));
}

function canTake(team: TeamNeed, player: AuctionPlayer): boolean {
  if (team.slots <= 0 || team.potRoom[player.pot] <= 0) {
    return false;
  }
  if (player.round === 1 && team.r1Need[player.pot] <= 0) {
    return false;
  }
  if (player.round === 2 && team.r2Need <= 0) {
    return false;
  }
  if (player.motherTeam === team.id && team.motherRoom <= 0) {
    return false;
  }
  return true;
}

function assign(team: TeamNeed, player: AuctionPlayer): void {
  team.slots -= 1;
  team.potRoom[player.pot] -= 1;
  if (player.round === 1) {
    team.r1Need[player.pot] -= 1;
  } else {
    team.r2Need -= 1;
  }
  if (player.motherTeam === team.id) {
    team.motherRoom -= 1;
  }
}

function countsMatch(
  needs: TeamNeed[],
  remaining: readonly AuctionPlayer[],
): boolean {
  if (needs.reduce((sum, team) => sum + team.slots, 0) !== remaining.length) {
    return false;
  }
  for (const pot of POTS) {
    const r1Need = needs.reduce((sum, team) => sum + team.r1Need[pot], 0);
    const r1Players = remaining.filter(
      (player) => player.round === 1 && player.pot === pot,
    ).length;
    if (r1Need !== r1Players) {
      return false;
    }
  }
  const r2Need = needs.reduce((sum, team) => sum + team.r2Need, 0);
  const r2Players = remaining.filter((player) => player.round === 2).length;
  return r2Need === r2Players;
}

function necessaryBounds(
  needs: TeamNeed[],
  remaining: readonly AuctionPlayer[],
): boolean {
  for (const player of remaining) {
    if (!needs.some((team) => canTake(team, player))) {
      return false;
    }
  }
  for (const team of needs) {
    const capable = remaining.filter((player) => canTake(team, player)).length;
    if (capable < team.slots) {
      return false;
    }
  }
  for (const teamId of BIDDING_TEAM_IDS) {
    const team = needs.find((item) => item.id === teamId);
    if (!team) {
      return false;
    }
    const own = remaining.filter((player) => player.motherTeam === teamId);
    const keepable = own.filter((player) => canTake(team, player)).length;
    const maxKeep = Math.min(team.motherRoom, keepable);
    const exportNeed = own.length - maxKeep;
    const exportable = own.filter((player) =>
      needs.some((other) => other.id !== teamId && canTake(other, player)),
    ).length;
    if (exportNeed > exportable) {
      return false;
    }
  }
  return true;
}

function propagate(
  needs: TeamNeed[],
  remaining: AuctionPlayer[],
): { needs: TeamNeed[]; remaining: AuctionPlayer[] } | null {
  const currentNeeds = cloneNeeds(needs);
  const currentRemaining = [...remaining];
  let changed = true;
  while (changed) {
    changed = false;
    if (
      !countsMatch(currentNeeds, currentRemaining) ||
      !necessaryBounds(currentNeeds, currentRemaining)
    ) {
      return null;
    }
    for (let index = 0; index < currentRemaining.length; index += 1) {
      const player = currentRemaining[index];
      if (!player) {
        continue;
      }
      const legalIndexes: number[] = [];
      for (let teamIndex = 0; teamIndex < currentNeeds.length; teamIndex += 1) {
        const team = currentNeeds[teamIndex];
        if (team && canTake(team, player)) {
          legalIndexes.push(teamIndex);
        }
      }
      if (legalIndexes.length === 0) {
        return null;
      }
      if (legalIndexes.length === 1) {
        const teamIndex = legalIndexes[0];
        const team =
          teamIndex === undefined ? undefined : currentNeeds[teamIndex];
        if (!team) {
          return null;
        }
        assign(team, player);
        currentRemaining.splice(index, 1);
        changed = true;
        break;
      }
    }
  }
  return { needs: currentNeeds, remaining: currentRemaining };
}

function search(needs: TeamNeed[], remaining: AuctionPlayer[]): boolean {
  const reduced = propagate(needs, remaining);
  if (reduced === null) {
    return false;
  }
  if (reduced.remaining.length === 0) {
    return reduced.needs.every((team) => team.slots === 0);
  }
  let pickIndex = 0;
  let fewest = Number.POSITIVE_INFINITY;
  for (let index = 0; index < reduced.remaining.length; index += 1) {
    const player = reduced.remaining[index];
    if (!player) {
      continue;
    }
    const options = reduced.needs.filter((team) =>
      canTake(team, player),
    ).length;
    if (options < fewest) {
      fewest = options;
      pickIndex = index;
    }
  }
  const player = reduced.remaining[pickIndex];
  if (!player) {
    return false;
  }
  const nextRemaining = reduced.remaining.filter(
    (_, index) => index !== pickIndex,
  );
  for (let teamIndex = 0; teamIndex < reduced.needs.length; teamIndex += 1) {
    const team = reduced.needs[teamIndex];
    if (!team || !canTake(team, player)) {
      continue;
    }
    const forked = cloneNeeds(reduced.needs);
    const nextTeam = forked[teamIndex];
    if (!nextTeam) {
      continue;
    }
    assign(nextTeam, player);
    if (search(forked, nextRemaining)) {
      return true;
    }
  }
  return false;
}

export function isAllocationFeasible(
  standings: readonly TeamStanding[],
  remainingPlayers: readonly AuctionPlayer[],
): boolean {
  const needs = teamNeedsFromStandings(standings);
  for (const team of needs) {
    if (
      team.slots !==
      team.r1Need.A + team.r1Need.B + team.r1Need.C + team.r2Need
    ) {
      return false;
    }
    if (team.motherRoom < 0) {
      return false;
    }
  }
  if (
    !countsMatch(needs, remainingPlayers) ||
    !necessaryBounds(needs, remainingPlayers)
  ) {
    return false;
  }
  if (remainingPlayers.length > EXACT_SEARCH_LIMIT) {
    return true;
  }
  return search(needs, [...remainingPlayers]);
}

export function applyHypotheticalPurchase(
  standings: readonly TeamStanding[],
  player: AuctionPlayer,
  teamId: TeamId,
  salePoints: number,
): TeamStanding[] {
  return standings.map((team) => {
    if (team.id !== teamId) {
      return team;
    }
    const isMother = player.motherTeam === team.id;
    const round1PotCounts = { ...team.round1PotCounts };
    if (player.round === 1) {
      round1PotCounts[player.pot] += 1;
    }
    const spent = team.spent + salePoints;
    const purchased = team.purchased + 1;
    return {
      ...team,
      spent,
      remaining: team.startingPurse - spent,
      purchased,
      potCounts: {
        ...team.potCounts,
        [player.pot]: team.potCounts[player.pot] + 1,
      },
      round1PotCounts,
      motherTeamPurchases: team.motherTeamPurchases + (isMother ? 1 : 0),
    };
  });
}
