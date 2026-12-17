import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";

import { AppThrottlerGuard } from "./common/guards/app-throttler.guard";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./modules/auth/auth.module";
import { AuditLogsModule } from "./modules/audit-logs/audit-logs.module";
import { HealthModule } from "./modules/health/health.module";
import { LiveScoreModule } from "./modules/live-score/live-score.module";
import { MatchesModule } from "./modules/matches/matches.module";
import { PlayersModule } from "./modules/players/players.module";
import { ScoringModule } from "./modules/scoring/scoring.module";
import { StatsModule } from "./modules/stats/stats.module";
import { TeamsModule } from "./modules/teams/teams.module";
import { TournamentsModule } from "./modules/tournaments/tournaments.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 120,
      },
    ]),
    DatabaseModule,
    HealthModule,
    AuthModule,
    AuditLogsModule,
    TeamsModule,
    PlayersModule,
    MatchesModule,
    LiveScoreModule,
    ScoringModule,
    StatsModule,
    TournamentsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
