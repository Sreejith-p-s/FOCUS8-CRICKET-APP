import { Body, Controller, Get, Param, Post, Req } from "@nestjs/common";
import { TournamentFormat } from "@prisma/client";
import { TournamentsService } from "./tournaments.service";

@Controller("tournaments")
export class TournamentsController {
  constructor(private readonly tournamentsService: TournamentsService) {}

  @Post()
  create(
    @Req() req: { user?: { id?: string } },
    @Body()
    body: {
      name: string;
      timezone?: string;
      format?: TournamentFormat;
    },
  ) {
    const userId = req.user?.id ?? "system";
    return this.tournamentsService.createTournament(userId, body);
  }

  @Get()
  list() {
    return this.tournamentsService.listTournaments();
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.tournamentsService.getTournament(id);
  }

  @Post(":id/entries")
  addEntry(
    @Param("id") id: string,
    @Body() body: { teamId: string; seed?: number; ownerUserId?: string },
  ) {
    return this.tournamentsService.addEntry(id, body);
  }

  @Post(":id/fixtures/preview")
  previewFixtures(@Body() body: { teamIds: string[] }) {
    return this.tournamentsService.previewRoundRobinFixtures(body.teamIds);
  }

  @Post(":id/fixtures/publish")
  publishFixtures(
    @Param("id") id: string,
    @Body() body: { stageName?: string },
  ) {
    return this.tournamentsService.publishFixtures(id, body.stageName);
  }

  @Get(":id/standings")
  getStandings(@Param("id") id: string) {
    return this.tournamentsService.getStandings(id);
  }

  @Post("stages/:stageId/lock")
  lockStage(@Param("stageId") stageId: string) {
    return this.tournamentsService.lockStage(stageId);
  }
}
