import { Controller, Get, Query } from "@nestjs/common";
import { UserRole } from "@prisma/client";

import { Roles } from "../../common/decorators/roles.decorator";
import { AuditLogsService } from "./audit-logs.service";

@Controller("audit-logs")
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Roles(UserRole.SUPER_ADMIN)
  @Get()
  list(
    @Query("matchId") matchId?: string,
    @Query("actorUserId") actorUserId?: string,
    @Query("action") action?: string,
    @Query("take") take?: string,
  ) {
    return this.auditLogsService.list({
      ...(matchId ? { matchId } : {}),
      ...(actorUserId ? { actorUserId } : {}),
      ...(action ? { action } : {}),
      ...(take ? { take } : {}),
    });
  }
}
