import { ForbiddenException } from "@nestjs/common";
import { MatchStatus, MatchVisibility, UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import type { LiveScoreGateway } from "./live-score.gateway";
import { LiveScoreService } from "./live-score.service";

function privateMatchPrisma() {
  return {
    match: {
      findUnique: vi.fn(
        (args: { where: { id?: string; matchCode?: string } }) => {
          if (args.where.id) {
            return Promise.resolve({ matchCode: "PRIV-2026-001" });
          }
          return Promise.resolve({
            id: "m_priv",
            matchCode: "PRIV-2026-001",
            status: MatchStatus.LIVE,
            resultMessage: null,
            visibility: MatchVisibility.PRIVATE,
            publishedRevision: 3,
            createdById: "org_1",
            scorerId: "scorer_1",
            overs: 7,
            rulesProfile: { ballsPerOver: 6, maxOvers: 7, playersPerSide: 8 },
            teamAId: "team_a",
            teamBId: "team_b",
            teamA: { id: "team_a", name: "Focus", shortName: "FOC" },
            teamB: { id: "team_b", name: "Rivals", shortName: "RIV" },
            updatedAt: new Date("2026-07-08T00:00:00.000Z"),
            matchState: {
              battingTeamId: "team_a",
              score: 12,
              wickets: 0,
              oversText: "1.2",
              target: null,
              requiredRuns: null,
              ballsRemaining: 34,
              snapshot: { lastOver: ["1", "1"] },
              updatedAt: new Date("2026-07-08T00:00:00.000Z"),
            },
            innings: [
              {
                id: "inn_1",
                inningsNumber: 1,
                battingTeamId: "team_a",
                bowlingTeamId: "team_b",
                target: null,
              },
              {
                id: "inn_2",
                inningsNumber: 2,
                battingTeamId: "team_b",
                bowlingTeamId: "team_a",
                target: 50,
              },
            ],
          });
        },
      ),
    },
    ballEvent: {
      findMany: vi.fn(() =>
        Promise.resolve([
          {
            id: "b1_late_seq",
            matchId: "m_priv",
            inningsId: "inn_1",
            sequenceNumber: 5,
            deliveryOrder: 1,
            strikerId: "p1",
            nonStrikerId: "p2",
            bowlerId: "b1",
            runsBatter: 1,
            extrasType: null,
            extrasRuns: 0,
            associatedExtrasType: null,
            associatedExtrasRuns: 0,
            newBatterId: null,
            isLegalBall: true,
            wicketType: null,
            outPlayerId: null,
            fielderId: null,
            createdById: "scorer_1",
            createdAt: new Date("2026-07-08T00:00:00.000Z"),
            isVoided: false,
          },
          {
            id: "b2",
            matchId: "m_priv",
            inningsId: "inn_2",
            sequenceNumber: 2,
            deliveryOrder: 1,
            strikerId: "p3",
            nonStrikerId: "p4",
            bowlerId: "b2",
            runsBatter: 4,
            extrasType: null,
            extrasRuns: 0,
            associatedExtrasType: null,
            associatedExtrasRuns: 0,
            newBatterId: null,
            isLegalBall: true,
            wicketType: null,
            outPlayerId: null,
            fielderId: null,
            createdById: "scorer_1",
            createdAt: new Date("2026-07-08T00:01:00.000Z"),
            isVoided: false,
          },
        ]),
      ),
    },
  } as unknown as PrismaService;
}

describe("LiveScoreService QA fixes", () => {
  it("M01: blocks anonymous or unauthorized viewers on PRIVATE matches, allows creator/scorer/admin, and decouples emitMatchUpdate", async () => {
    const emitToMatch = vi.fn();
    const gateway = { emitToMatch } as unknown as LiveScoreGateway;
    const service = new LiveScoreService(privateMatchPrisma(), gateway);

    await expect(service.getLiveScore("PRIV-2026-001")).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.getScorecard("PRIV-2026-001", {
        id: "stranger",
        role: UserRole.PLAYER,
      }),
    ).rejects.toThrow(ForbiddenException);

    const allowedScorer = await service.getLiveScore("PRIV-2026-001", {
      id: "scorer_1",
      role: UserRole.SCORER,
    });
    expect(allowedScorer.visibility).toBe(MatchVisibility.PRIVATE);
    expect(allowedScorer.score).toBe(12);

    await service.emitMatchUpdate("m_priv", "match:score-updated");
    expect(emitToMatch).toHaveBeenCalledWith(
      "PRIV-2026-001",
      "match:score-updated",
      expect.objectContaining<Record<string, unknown>>({ score: 12 }),
    );
  });

  it("L01: returns per-innings scorecards separately in getScorecard", async () => {
    const gateway = { emitToMatch: vi.fn() } as unknown as LiveScoreGateway;
    const service = new LiveScoreService(privateMatchPrisma(), gateway);

    const card = await service.getScorecard("PRIV-2026-001", {
      id: "admin_1",
      role: UserRole.SUPER_ADMIN,
    });

    expect(card.innings).toHaveLength(2);
    expect(card.innings[0]?.battingTeamName).toBe("Focus");
    expect(card.innings[0]?.total).toBe(1);
    expect(card.innings[1]?.battingTeamName).toBe("Rivals");
    expect(card.innings[1]?.total).toBe(4);
    expect(card.innings[1]?.target).toBe(50);
  });
});
