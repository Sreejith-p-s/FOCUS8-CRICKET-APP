import { Controller, Get, Param, Req } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";

import { PublicRoute } from "../../common/decorators/public-route.decorator";
import type { AuthenticatedRequest } from "../../common/types/authenticated-request";
import { LiveScoreService } from "./live-score.service";

@Throttle({ default: { limit: 120, ttl: 60_000 } })
@PublicRoute()
@Controller("live/:matchCode")
export class LiveScoreController {
  constructor(private readonly liveScoreService: LiveScoreService) {}

  @Get()
  score(
    @Param("matchCode") matchCode: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.liveScoreService.getLiveScore(matchCode, req.user);
  }

  @Get("scorecard")
  scorecard(
    @Param("matchCode") matchCode: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.liveScoreService.getScorecard(matchCode, req.user);
  }

  @Get("commentary")
  commentary(
    @Param("matchCode") matchCode: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.liveScoreService.getCommentary(matchCode, req.user);
  }

  @Get("overlay")
  overlay(
    @Param("matchCode") matchCode: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.liveScoreService.getLiveScore(matchCode, req.user);
  }
}
