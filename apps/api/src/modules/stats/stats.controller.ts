import { Controller, Get, Param } from "@nestjs/common";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { StatsService } from "./stats.service";

@Controller("stats")
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get("leaderboard")
  leaderboard() {
    return this.statsService.leaderboard();
  }

  @Get("players/:playerId")
  playerStats(
    @Param("playerId") playerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statsService.playerStats(playerId, user);
  }

  @Get("teams/:teamId")
  teamStats(@Param("teamId") teamId: string) {
    return this.statsService.teamStats(teamId);
  }
}
