import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { UserRole } from "@prisma/client";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { AddTeamPlayerDto } from "./dto/add-team-player.dto";
import { CreateTeamDto } from "./dto/create-team.dto";
import { UpdateTeamDto } from "./dto/update-team.dto";
import { TeamsService } from "./teams.service";

@Controller("teams")
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.TEAM_CAPTAIN)
  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateTeamDto) {
    return this.teamsService.create(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.teamsService.list(user);
  }

  @Get(":teamId")
  get(@Param("teamId") teamId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.teamsService.get(teamId, user);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.TEAM_CAPTAIN)
  @Patch(":teamId")
  update(
    @Param("teamId") teamId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTeamDto,
  ) {
    return this.teamsService.update(teamId, user, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.TEAM_CAPTAIN)
  @Post(":teamId/players")
  addPlayer(
    @Param("teamId") teamId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AddTeamPlayerDto,
  ) {
    return this.teamsService.addPlayer(teamId, user, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.TEAM_CAPTAIN)
  @Delete(":teamId/players/:playerId")
  removePlayer(
    @Param("teamId") teamId: string,
    @Param("playerId") playerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.teamsService.removePlayer(teamId, playerId, user);
  }
}
