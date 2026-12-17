import { HttpException, UnauthorizedException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import type { JwtService } from "@nestjs/jwt";
import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../database/prisma.service";
import { AuthService } from "./auth.service";

type MockChallenge = {
  id: string;
  channel: string;
  contact: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  resendCount: number;
  expiresAt: Date;
  consumedAt: Date | null;
};

type MockUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  role: UserRole;
};

type MockIdentity = {
  userId: string;
  provider: string;
  subject: string;
  verifiedContact: string;
  user?: MockUser;
};

describe("AuthService OTP flow", () => {
  it("starts a challenge with masked contact and verifies into least-privilege PLAYER user", async () => {
    const challenges = new Map<string, MockChallenge>();
    const users = new Map<string, MockUser>();
    const identities = new Map<string, MockIdentity>();

    const tx = {
      authChallenge: {
        create: vi.fn(
          ({
            data,
          }: {
            data: Omit<
              MockChallenge,
              "id" | "attempts" | "maxAttempts" | "resendCount" | "consumedAt"
            >;
          }) => {
            const item: MockChallenge = {
              id: "ch_1",
              attempts: 0,
              maxAttempts: 5,
              resendCount: 0,
              consumedAt: null,
              ...data,
            };
            challenges.set(item.id, item);
            return Promise.resolve(item);
          },
        ),
        findUnique: vi.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve(challenges.get(where.id) ?? null),
        ),
        update: vi.fn(
          ({
            where,
            data,
          }: {
            where: { id: string };
            data: Partial<MockChallenge>;
          }) => {
            const current = challenges.get(where.id);
            if (!current) return Promise.reject(new Error("Missing challenge"));
            const item = { ...current, ...data };
            challenges.set(where.id, item);
            return Promise.resolve(item);
          },
        ),
      },
      authIdentity: {
        findUnique: vi.fn(
          ({
            where,
          }: {
            where: { provider_subject: { provider: string; subject: string } };
          }) =>
            Promise.resolve(
              identities.get(
                `${where.provider_subject.provider}:${where.provider_subject.subject}`,
              ) ?? null,
            ),
        ),
        create: vi.fn(({ data }: { data: MockIdentity }) => {
          identities.set(`${data.provider}:${data.subject}`, data);
          return Promise.resolve(data);
        }),
      },
      user: {
        findFirst: vi.fn(() => Promise.resolve(null)),
        findUnique: vi.fn(() => Promise.resolve(null)),
        create: vi.fn(({ data }: { data: Omit<MockUser, "id"> }) => {
          const user: MockUser = { id: "u_1", ...data };
          users.set(user.id, user);
          return Promise.resolve(user);
        }),
      },
      refreshToken: {
        create: vi.fn(({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve(data),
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
        <T>(cb: (client: typeof tx) => Promise<T>): Promise<T> => cb(tx),
      ),
    };

    const jwtService = {
      signAsync: vi.fn(() => Promise.resolve("jwt.token.value")),
      decode: vi.fn(() => ({ jti: "jti_1" })),
    };
    const config = {
      get: vi.fn(() => "development"),
      getOrThrow: vi.fn(() => "secret"),
    };

    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      config as unknown as ConfigService,
    );
    const start = await service.startChallenge({
      channel: "PHONE",
      contact: "+91 98765 43210",
    });

    expect(start.challengeId).toBe("ch_1");
    expect(start.maskedContact).toBe("***3210");
    expect(start.devPreviewCode).toHaveLength(6);

    await expect(
      service.verifyChallenge({
        challengeId: start.challengeId,
        code: "000000",
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const verified = await service.verifyChallenge({
      challengeId: start.challengeId,
      code: start.devPreviewCode!,
      name: "Aarav",
    });

    expect(verified.user.role).toBe(UserRole.PLAYER);
    expect(verified.tokens.accessToken).toBe("jwt.token.value");

    await expect(
      service.verifyChallenge({
        challengeId: start.challengeId,
        code: start.devPreviewCode!,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("enforces resend limits on OTP challenges", async () => {
    const codeHash = await bcrypt.hash("123456", 10);
    const prisma = {
      authChallenge: {
        findUnique: vi.fn(() =>
          Promise.resolve({
            id: "ch_2",
            channel: "EMAIL",
            contact: "a@b.com",
            codeHash,
            resendCount: 3,
            consumedAt: null,
          }),
        ),
      },
    };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      {} as JwtService,
      { get: () => "development" } as unknown as ConfigService,
    );

    await expect(
      service.startChallenge({
        channel: "EMAIL",
        contact: "a@b.com",
        challengeId: "ch_2",
      }),
    ).rejects.toBeInstanceOf(HttpException);
  });
});
