import { UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import type { Reflector } from "@nestjs/core";
import type { JwtService } from "@nestjs/jwt";
import { UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequest } from "../types/authenticated-request";
import { JwtAuthGuard } from "./jwt-auth.guard";

function makeContext(authorization?: string): {
  context: ExecutionContext;
  request: AuthenticatedRequest;
} {
  const request = {
    headers: authorization ? { authorization } : {},
  } as unknown as AuthenticatedRequest;

  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;

  return { context, request };
}

describe("JwtAuthGuard", () => {
  it("A03: populates request.user on @PublicRoute() when valid Bearer token is sent, and falls back to anonymous otherwise", async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => true),
    } as unknown as Reflector;
    const jwtService = {
      verifyAsync: vi.fn((token: string) =>
        token === "good-token"
          ? Promise.resolve({
              sub: "scorer_1",
              email: "scorer@example.com",
              role: UserRole.SCORER,
            })
          : Promise.reject(new Error("invalid token")),
      ),
    } as unknown as JwtService;
    const config = {
      getOrThrow: vi.fn(() => "test-secret"),
    } as unknown as ConfigService;

    const guard = new JwtAuthGuard(reflector, jwtService, config);

    const valid = makeContext("Bearer good-token");
    await expect(guard.canActivate(valid.context)).resolves.toBe(true);
    expect(valid.request.user).toEqual({
      id: "scorer_1",
      email: "scorer@example.com",
      role: UserRole.SCORER,
    });

    const bad = makeContext("Bearer expired-token");
    await expect(guard.canActivate(bad.context)).resolves.toBe(true);
    expect(bad.request.user).toBeUndefined();

    const anon = makeContext();
    await expect(guard.canActivate(anon.context)).resolves.toBe(true);
    expect(anon.request.user).toBeUndefined();
  });

  it("rejects private routes with missing Bearer token", async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => false),
    } as unknown as Reflector;
    const guard = new JwtAuthGuard(
      reflector,
      {} as JwtService,
      {} as ConfigService,
    );

    const { context } = makeContext();
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
