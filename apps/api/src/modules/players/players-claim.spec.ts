import { ConflictException, ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { PlayersService } from "./players.service";

type MockPlayer = {
  id: string;
  name: string;
  phone?: string;
  isClaimed: boolean;
  claimedByUserId: string | null;
  teams: unknown[];
  careerStats: unknown;
};

type MockClaim = {
  id: string;
  playerId: string;
  tokenHash: string;
  intendedContact: string | null;
  requiresReview: boolean;
  status: string;
  expiresAt: Date;
  createdById: string;
  redeemedByUserId?: string;
  redeemedAt?: Date;
};

describe("PlayersService claim workflow", () => {
  it("claims an unclaimed player profile atomically without elevating user role", async () => {
    const claims = new Map<string, MockClaim>();
    const players = new Map<string, MockPlayer>([
      [
        "p_1",
        {
          id: "p_1",
          name: "Rohit",
          phone: "+919876543210",
          isClaimed: false,
          claimedByUserId: null,
          teams: [],
          careerStats: null,
        },
      ],
    ]);

    const tx = {
      player: {
        findUnique: vi.fn(
          ({ where }: { where: { id?: string; claimedByUserId?: string } }) => {
            if (where.id) return Promise.resolve(players.get(where.id) ?? null);
            if (where.claimedByUserId) {
              return Promise.resolve(
                [...players.values()].find(
                  (p) => p.claimedByUserId === where.claimedByUserId,
                ) ?? null,
              );
            }
            return Promise.resolve(null);
          },
        ),
        update: vi.fn(
          ({
            where,
            data,
          }: {
            where: { id: string };
            data: Partial<MockPlayer>;
          }) => {
            const current = players.get(where.id);
            if (!current) return Promise.reject(new Error("Missing player"));
            const updated = { ...current, ...data };
            players.set(where.id, updated);
            return Promise.resolve(updated);
          },
        ),
      },
      playerClaim: {
        create: vi.fn(({ data }: { data: Omit<MockClaim, "id"> }) => {
          const c: MockClaim = { id: "cl_1", ...data };
          claims.set(c.tokenHash, c);
          return Promise.resolve(c);
        }),
        findUnique: vi.fn(({ where }: { where: { tokenHash: string } }) => {
          const c = claims.get(where.tokenHash);
          if (!c) return Promise.resolve(null);
          return Promise.resolve({ ...c, player: players.get(c.playerId) });
        }),
        update: vi.fn(
          ({
            where,
            data,
          }: {
            where: { id: string };
            data: Partial<MockClaim>;
          }) => {
            const found = [...claims.values()].find((c) => c.id === where.id);
            if (!found) return Promise.reject(new Error("Missing claim"));
            const updated = { ...found, ...data };
            claims.set(updated.tokenHash, updated);
            return Promise.resolve(updated);
          },
        ),
      },
      user: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "u_player",
            email: "rohit@example.com",
            phone: "+919876543210",
            authIdentities: [{ verifiedContact: "+919876543210" }],
          }),
        ),
      },
      auditLog: {
        create: vi.fn(({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve(data),
        ),
      },
    };
    const prisma = {
      ...tx,
      $transaction: vi.fn(
        async <T>(cb: (client: typeof tx) => Promise<T>): Promise<T> => cb(tx),
      ),
    };

    const service = new PlayersService(prisma as unknown as PrismaService);
    const organizer = {
      id: "u_org",
      email: "org@focus.local",
      role: UserRole.ORGANIZER,
    };
    const invite = await service.createClaimInvite("p_1", organizer, {});

    expect(invite.requiresReview).toBe(false);
    expect(invite.inviteToken).toBeTruthy();

    prisma.user.findUnique.mockResolvedValueOnce({
      id: "u_other",
      email: "other@example.com",
      phone: "+910000000000",
      authIdentities: [],
    });
    await expect(
      service.redeemClaim(
        { id: "u_other", email: "other@example.com", role: UserRole.PLAYER },
        { inviteToken: invite.inviteToken },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const claimed = await service.redeemClaim(
      { id: "u_player", email: "rohit@example.com", role: UserRole.PLAYER },
      { inviteToken: invite.inviteToken },
    );
    expect(claimed.isClaimed).toBe(true);
    expect(claimed.claimedByUserId).toBe("u_player");
    expect("phone" in claimed).toBe(false);

    await expect(
      service.redeemClaim(
        { id: "u_player", email: "rohit@example.com", role: UserRole.PLAYER },
        { inviteToken: invite.inviteToken },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
