import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { FixtureStatus, Prisma, TournamentFormat } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";

export interface StandingsRow {
  teamId: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  runsFor: number;
  ballsFor: number;
  runsAgainst: number;
  ballsAgainst: number;
  nrr: number | null;
}

@Injectable()
export class TournamentsService {
  constructor(private readonly prisma: PrismaService) {}

  async createTournament(
    ownerUserId: string,
    input: {
      name: string;
      timezone?: string;
      format?: TournamentFormat;
      rulesConfig?: Prisma.InputJsonValue;
    },
  ) {
    return this.prisma.tournament.create({
      data: {
        ownerUserId,
        name: input.name,
        timezone: input.timezone ?? "UTC",
        format: input.format ?? TournamentFormat.ROUND_ROBIN,
        rulesConfig: input.rulesConfig ?? {},
      },
    });
  }

  async listTournaments() {
    return this.prisma.tournament.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        _count: { select: { entries: true, fixtures: true } },
      },
    });
  }

  async getTournament(id: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id },
      include: {
        entries: true,
        stages: { orderBy: { stageOrder: "asc" } },
        fixtures: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!tournament) throw new NotFoundException("Tournament not found");
    return tournament;
  }

  async addEntry(
    tournamentId: string,
    input: { teamId: string; seed?: number; ownerUserId?: string },
  ) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      select: { id: true },
    });
    if (!tournament) throw new NotFoundException("Tournament not found");

    return this.prisma.tournamentEntry.create({
      data: {
        tournamentId,
        teamId: input.teamId,
        seed: input.seed ?? null,
        ownerUserId: input.ownerUserId ?? null,
      },
    });
  }

  previewRoundRobinFixtures(
    teamIds: string[],
  ): Array<{ teamAId: string; teamBId: string }> {
    if (teamIds.length < 2) {
      throw new BadRequestException("At least 2 teams are required");
    }
    const pairs: Array<{ teamAId: string; teamBId: string }> = [];
    for (let i = 0; i < teamIds.length; i++) {
      for (let j = i + 1; j < teamIds.length; j++) {
        const teamAId = teamIds[i];
        const teamBId = teamIds[j];
        if (teamAId && teamBId) {
          pairs.push({ teamAId, teamBId });
        }
      }
    }
    return pairs;
  }

  async publishFixtures(tournamentId: string, stageName = "Group Stage") {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { entries: true },
    });
    if (!tournament) throw new NotFoundException("Tournament not found");

    const teamIds = tournament.entries.map((e) => e.teamId);
    const pairs = this.previewRoundRobinFixtures(teamIds);

    return this.prisma.$transaction(async (tx) => {
      const stage = await tx.tournamentStage.create({
        data: {
          tournamentId,
          name: stageName,
          stageOrder: 1,
          qualificationPolicy: {},
        },
      });

      const fixtures = await Promise.all(
        pairs.map((pair) =>
          tx.fixture.create({
            data: {
              tournamentId,
              stageId: stage.id,
              teamAId: pair.teamAId,
              teamBId: pair.teamBId,
              status: FixtureStatus.SCHEDULED,
            },
          }),
        ),
      );

      return { stage, fixtures };
    });
  }

  async getStandings(tournamentId: string, ballsPerOver = 6) {
    const fixtures = await this.prisma.fixture.findMany({
      where: { tournamentId },
      include: {
        contributions: {
          where: { effective: true },
          orderBy: { resultRevision: "desc" },
          take: 1,
        },
      },
    });

    const table = new Map<string, StandingsRow>();
    const ensureRow = (teamId: string): StandingsRow => {
      let row = table.get(teamId);
      if (!row) {
        row = {
          teamId,
          played: 0,
          won: 0,
          lost: 0,
          tied: 0,
          noResult: 0,
          points: 0,
          runsFor: 0,
          ballsFor: 0,
          runsAgainst: 0,
          ballsAgainst: 0,
          nrr: null,
        };
        table.set(teamId, row);
      }
      return row;
    };

    for (const fixture of fixtures) {
      if (!fixture.teamAId || !fixture.teamBId) continue;
      const rowA = ensureRow(fixture.teamAId);
      const rowB = ensureRow(fixture.teamBId);
      const contrib = fixture.contributions[0];
      if (!contrib) continue;

      rowA.played += 1;
      rowB.played += 1;
      rowA.points += contrib.teamAPoints;
      rowB.points += contrib.teamBPoints;

      if (contrib.isNoResult) {
        rowA.noResult += 1;
        rowB.noResult += 1;
        continue;
      }

      if (contrib.isTie) {
        rowA.tied += 1;
        rowB.tied += 1;
      } else if (contrib.winnerTeamId === fixture.teamAId) {
        rowA.won += 1;
        rowB.lost += 1;
      } else if (contrib.winnerTeamId === fixture.teamBId) {
        rowB.won += 1;
        rowA.lost += 1;
      }

      rowA.runsFor += contrib.teamARunsFor;
      rowA.ballsFor += contrib.teamABallsFor;
      rowA.runsAgainst += contrib.teamARunsAgn;
      rowA.ballsAgainst += contrib.teamABallsAgn;

      rowB.runsFor += contrib.teamBRunsFor;
      rowB.ballsFor += contrib.teamBBallsFor;
      rowB.runsAgainst += contrib.teamBRunsAgn;
      rowB.ballsAgainst += contrib.teamBBallsAgn;
    }

    const rows = Array.from(table.values()).map((row) => {
      if (row.ballsFor > 0 && row.ballsAgainst > 0) {
        const oversFor = row.ballsFor / ballsPerOver;
        const oversAgainst = row.ballsAgainst / ballsPerOver;
        const nrr = row.runsFor / oversFor - row.runsAgainst / oversAgainst;
        row.nrr = Number(nrr.toFixed(3));
      }
      return row;
    });

    rows.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      return (b.nrr ?? -Infinity) - (a.nrr ?? -Infinity);
    });

    return rows;
  }

  async lockStage(stageId: string) {
    const stage = await this.prisma.tournamentStage.findUnique({
      where: { id: stageId },
      select: { id: true },
    });
    if (!stage) throw new NotFoundException("Stage not found");

    return this.prisma.tournamentStage.update({
      where: { id: stageId },
      data: { isLocked: true },
    });
  }
}
