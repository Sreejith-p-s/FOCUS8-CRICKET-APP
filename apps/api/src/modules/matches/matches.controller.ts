import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { UserRole } from "@prisma/client";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { MatchAccessGuard } from "../../common/guards/match-access.guard";
import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { AssignScorerDto } from "./dto/assign-scorer.dto";
import { CreateMatchDto } from "./dto/create-match.dto";
import { MatchReasonDto } from "./dto/match-reason.dto";
import { PlayingXiDto } from "./dto/playing-xi.dto";
import { TossDto } from "./dto/toss.dto";
import { UpdateMatchDto } from "./dto/update-match.dto";
import { MatchesService } from "./matches.service";

@Controller("matches")
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateMatchDto) {
    return this.matchesService.create(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.matchesService.list(user);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @Get("scorers")
  listScorers() {
    return this.matchesService.listScorers();
  }

  @Get(":matchId")
  get(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.matchesService.get(matchId, user);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @UseGuards(MatchAccessGuard)
  @Patch(":matchId")
  update(@Param("matchId") matchId: string, @Body() dto: UpdateMatchDto) {
    return this.matchesService.update(matchId, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/playing-xi")
  playingXi(@Param("matchId") matchId: string, @Body() dto: PlayingXiDto) {
    return this.matchesService.setPlayingXi(matchId, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/toss")
  toss(@Param("matchId") matchId: string, @Body() dto: TossDto) {
    return this.matchesService.setToss(matchId, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/assign-scorer")
  assignScorer(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AssignScorerDto,
  ) {
    return this.matchesService.assignScorer(matchId, dto, user.id);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/start")
  start(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.matchesService.start(matchId, user);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/complete")
  complete(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.matchesService.complete(matchId, user);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/start-chase")
  startChase(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.matchesService.startChase(matchId, user);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/finalize")
  finalize(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.matchesService.finalize(matchId, user);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/reopen")
  reopen(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: MatchReasonDto,
  ) {
    return this.matchesService.reopen(matchId, user, dto.reason ?? "");
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/pause")
  pause(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: MatchReasonDto,
  ) {
    return this.matchesService.pause(matchId, user, dto.reason ?? "");
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.SCORER)
  @UseGuards(MatchAccessGuard)
  @Post(":matchId/resume")
  resume(
    @Param("matchId") matchId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.matchesService.resume(matchId, user);
  }
}
