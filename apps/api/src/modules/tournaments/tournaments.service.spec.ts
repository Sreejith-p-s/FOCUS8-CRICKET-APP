import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../../database/prisma.service";
import { TournamentsService } from "./tournaments.service";

describe("TournamentsService", () => {
  it("generates 10 round-robin fixtures for 5 FPL teams (4 matches per team)", () => {
    const service = new TournamentsService({} as unknown as PrismaService);
    const teams = [
      "Nexus9",
      "RockStars",
      "TurfTitans",
      "AllrounderCartel",
      "PlanBSquad",
    ];
    const fixtures = service.previewRoundRobinFixtures(teams);

    expect(fixtures).toHaveLength(10);
    for (const team of teams) {
      const count = fixtures.filter(
        (f) => f.teamAId === team || f.teamBId === team,
      ).length;
      expect(count).toBe(4);
    }
  });

  it("computes standings and NRR from effective result contributions", async () => {
    const prisma = {
      fixture: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "f1",
            teamAId: "t1",
            teamBId: "t2",
            contributions: [
              {
                effective: true,
                resultRevision: 1,
                winnerTeamId: "t1",
                isTie: false,
                isNoResult: false,
                teamAPoints: 2,
                teamBPoints: 0,
                teamARunsFor: 70,
                teamABallsFor: 42,
                teamARunsAgn: 56,
                teamABallsAgn: 42,
                teamBRunsFor: 56,
                teamBBallsFor: 42,
                teamBRunsAgn: 70,
                teamBBallsAgn: 42,
              },
            ],
          },
        ]),
      },
    } as unknown as PrismaService;

    const service = new TournamentsService(prisma);
    const standings = await service.getStandings("tour_1", 6);

    expect(standings).toHaveLength(2);
    expect(standings[0]).toMatchObject({
      teamId: "t1",
      played: 1,
      won: 1,
      points: 2,
      nrr: 2,
    });
    expect(standings[1]).toMatchObject({
      teamId: "t2",
      played: 1,
      lost: 1,
      points: 0,
      nrr: -2,
    });
  });
});
