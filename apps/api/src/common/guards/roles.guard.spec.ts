import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import { RolesGuard } from "./roles.guard";
import type { AuthenticatedUser } from "../types/authenticated-request";

function contextWithUser(user?: AuthenticatedUser): ExecutionContext {
  return {
    getHandler: () => contextWithUser,
    getClass: () => RolesGuard,
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe("RolesGuard", () => {
  it("allows routes without role metadata", () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => undefined),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(contextWithUser())).toBe(true);
  });

  it("allows users with a required role", () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => [UserRole.SCORER]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(
      guard.canActivate(
        contextWithUser({
          id: "user_1",
          email: "scorer@example.com",
          role: UserRole.SCORER,
        }),
      ),
    ).toBe(true);
  });

  it("rejects users without a required role", () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => [UserRole.SCORER]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() =>
      guard.canActivate(
        contextWithUser({
          id: "user_1",
          email: "player@example.com",
          role: UserRole.PLAYER,
        }),
      ),
    ).toThrow(ForbiddenException);
  });
});
