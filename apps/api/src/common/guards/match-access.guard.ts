import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { UserRole } from "@prisma/client";

import { PrismaService } from "../../database/prisma.service";
import type { AuthenticatedRequest } from "../types/authenticated-request";

@Injectable()
export class MatchAccessGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    const matchParam = request.params.matchId;
    const matchId = Array.isArray(matchParam) ? matchParam[0] : matchParam;

    if (!user) throw new ForbiddenException("Authenticated user required");
    if (!matchId)
      throw new ForbiddenException("matchId route parameter required");
    if (user.role === UserRole.SUPER_ADMIN) return true;

    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: {
        createdById: true,
        scorerId: true,
      },
    });

    if (!match) throw new NotFoundException("Match not found");

    const canAccess =
      (user.role === UserRole.ORGANIZER && match.createdById === user.id) ||
      (user.role === UserRole.SCORER && match.scorerId === user.id);

    if (!canAccess) {
      throw new ForbiddenException("No access to this match");
    }

    return true;
  }
}
