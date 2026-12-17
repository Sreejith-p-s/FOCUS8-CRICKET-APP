import { Module } from "@nestjs/common";

import { MatchAccessGuard } from "../../common/guards/match-access.guard";
import { LiveScoreModule } from "../live-score/live-score.module";
import { StatsModule } from "../stats/stats.module";
import { ScoringController } from "./scoring.controller";
import { ScoringService } from "./scoring.service";

@Module({
  imports: [LiveScoreModule, StatsModule],
  controllers: [ScoringController],
  providers: [ScoringService, MatchAccessGuard],
  exports: [ScoringService],
})
export class ScoringModule {}
