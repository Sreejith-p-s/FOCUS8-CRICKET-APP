import { Module } from "@nestjs/common";

import { LiveScoreController } from "./live-score.controller";
import { LiveScoreGateway } from "./live-score.gateway";
import { LiveScoreService } from "./live-score.service";

@Module({
  controllers: [LiveScoreController],
  providers: [LiveScoreGateway, LiveScoreService],
  exports: [LiveScoreService],
})
export class LiveScoreModule {}
