import { MatchStatus } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import type { LiveScoreGateway } from "./live-score.gateway";
import { LiveScoreService } from "./live-score.service";

function prismaMock(): PrismaService {
  return {
    match: {
      findUnique: vi.fn(
        (args: { where: { id?: string; matchCode?: string } }) => {
          if (args.where.id) {
            return Promise.resolve({ matchCode: "FOC-LOC-2026-ABC123" });
          }

          return Promise.resolve({
            id: "match_1",
            matchCode: "FOC-LOC-2026-ABC123",
            status: MatchStatus.LIVE,
            teamAId: "team_a",
            teamBId: "team_b",
            teamA: { id: "team_a", name: "Focus" },
            teamB: { id: "team_b", name: "Local" },
            matchState: {
              battingTeamId: "team_a",
              score: 42,
              wickets: 2,
              oversText: "5.1",
              target: null,
              requiredRuns: null,
              ballsRemaining: 29,
              snapshot: { lastOver: ["1", "4"] },
            },
            innings: [],
          });
        },
      ),
    },
  } as unknown as PrismaService;
}

describe("LiveScoreService", () => {
  it("builds public live score payload", async () => {
    const service = new LiveScoreService(prismaMock(), {
      emitToMatch: vi.fn(),
    } as unknown as LiveScoreGateway);

    await expect(
      service.getLiveScore("FOC-LOC-2026-ABC123"),
    ).resolves.toMatchObject({
      matchCode: "FOC-LOC-2026-ABC123",
      battingTeam: "Focus",
      score: 42,
      wickets: 2,
      oversText: "5.1",
    });
  });

  it("emits committed updates to match room by code", async () => {
    const emitToMatch = vi.fn();
    const gateway = { emitToMatch } as unknown as LiveScoreGateway;
    const service = new LiveScoreService(prismaMock(), gateway);

    await service.emitMatchUpdate("match_1", "match:score-updated");

    expect(emitToMatch).toHaveBeenCalledWith(
      "FOC-LOC-2026-ABC123",
      "match:score-updated",
      expect.objectContaining<Record<string, unknown>>({ score: 42 }),
    );
  });
});
