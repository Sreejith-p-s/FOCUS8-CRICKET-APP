import { BadRequestException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { PrismaService } from "../../database/prisma.service";

type AuditLogFilters = {
  matchId?: string;
  actorUserId?: string;
  action?: string;
  take?: string;
};

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(filters: AuditLogFilters) {
    const take = this.take(filters.take);
    const where: Prisma.AuditLogWhereInput = {
      ...(filters.matchId ? { matchId: filters.matchId } : {}),
      ...(filters.actorUserId ? { actorUserId: filters.actorUserId } : {}),
      ...(filters.action ? { action: filters.action.trim() } : {}),
    };

    return this.prisma.auditLog.findMany({
      where,
      take,
      orderBy: { createdAt: "desc" },
      include: {
        actor: {
          select: { id: true, name: true, email: true, role: true },
        },
        match: {
          select: { id: true, matchCode: true, status: true },
        },
      },
    });
  }

  private take(value: string | undefined): number {
    if (!value) return 50;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 200) {
      throw new BadRequestException(
        "take must be an integer between 1 and 200",
      );
    }
    return parsed;
  }
}
