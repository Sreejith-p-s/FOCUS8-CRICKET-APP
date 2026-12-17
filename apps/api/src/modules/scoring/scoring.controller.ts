import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { UserRole } from "@prisma/client";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { MatchAccessGuard } from "../../common/guards/match-access.guard";
import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { CorrectBallDto } from "./dto/correct-ball.dto";
import { EndInningsDto } from "./dto/end-innings.dto";
import { ScoreBallDto } from "./dto/score-ball.dto";
import { SwapStrikeDto } from "./dto/swap-strike.dto";
import { UndoBallDto } from "./dto/undo-ball.dto";
import { ScoringService } from "./scoring.service";

@Throttle({ default: { limit: 90, ttl: 60_000 } })
@Controller("matches/:matchId")
@UseGuards(MatchAccessGuard)
export class ScoringController {
  constructor(private readonly scoringService: ScoringService) {}

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @Post("score-ball")
  scoreBall(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ScoreBallDto,
  ) {
    return this.scoringService.scoreBall(matchId, user, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @Post("undo-last-ball")
  undoLastBall(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto?: UndoBallDto,
  ) {
    return this.scoringService.undoLastBall(matchId, user, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @Post("correct-ball")
  correctBall(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CorrectBallDto,
  ) {
    return this.scoringService.correctBall(matchId, user, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @Post("correct-ball/preview")
  previewCorrection(
    @Param("matchId") matchId: string,
    @Body() dto: CorrectBallDto,
  ) {
    return this.scoringService.previewCorrection(matchId, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @Post("swap-strike")
  swapStrike(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SwapStrikeDto,
  ) {
    return this.scoringService.swapStrike(matchId, user, dto.reason ?? "");
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @Post("end-innings")
  endInnings(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: EndInningsDto,
  ) {
    return this.scoringService.endInnings(matchId, user, dto);
  }

  @Get("events")
  events(@Param("matchId") matchId: string) {
    return this.scoringService.events(matchId);
  }

  @Get("scorecard")
  scorecard(@Param("matchId") matchId: string) {
    return this.scoringService.scorecard(matchId);
  }
}
