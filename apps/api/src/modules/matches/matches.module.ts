import { Module } from "@nestjs/common";

import { MatchAccessGuard } from "../../common/guards/match-access.guard";
import { StatsModule } from "../stats/stats.module";
import { MatchesController } from "./matches.controller";
import { MatchesService } from "./matches.service";

@Module({
  imports: [StatsModule],
  controllers: [MatchesController],
  providers: [MatchesService, MatchAccessGuard],
  exports: [MatchesService],
})
export class MatchesModule {}
