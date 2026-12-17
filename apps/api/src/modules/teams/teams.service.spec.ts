import { ConflictException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { TeamsService } from "./teams.service";

function prismaWithExistingTeamPlayer(): PrismaService {
  return {
    team: {
      findUnique: vi.fn(() =>
        Promise.resolve({ id: "team_1", createdById: "organizer_1" }),
      ),
    },
    player: {
      findUnique: vi.fn(() => Promise.resolve({ id: "player_1" })),
    },
    teamPlayer: {
      findUnique: vi.fn(() => Promise.resolve({ id: "team_player_1" })),
      create: vi.fn(),
    },
  } as unknown as PrismaService;
}

describe("TeamsService", () => {
  it("prevents adding the same player to a team twice", async () => {
    const service = new TeamsService(prismaWithExistingTeamPlayer());

    await expect(
      service.addPlayer(
        "team_1",
        {
          id: "organizer_1",
          email: "organizer@example.com",
          role: UserRole.ORGANIZER,
        },
        { playerId: "player_1" },
      ),
    ).rejects.toThrow(ConflictException);
  });
});
