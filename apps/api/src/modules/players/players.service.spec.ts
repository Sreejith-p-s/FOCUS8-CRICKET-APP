import { ConflictException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { PlayersService } from "./players.service";

function prismaWithExistingPhone(): PrismaService {
  return {
    player: {
      findFirst: vi.fn(() => Promise.resolve({ id: "player_existing" })),
      create: vi.fn(),
    },
  } as unknown as PrismaService;
}

describe("PlayersService", () => {
  it("prevents creating duplicate players by phone", async () => {
    const service = new PlayersService(prismaWithExistingPhone());

    await expect(
      service.create({
        name: "Rahul",
        phone: "+919999999999",
      }),
    ).rejects.toThrow(ConflictException);
  });
});
