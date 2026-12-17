import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { UserRole } from "@prisma/client";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { CreatePlayerDto } from "./dto/create-player.dto";
import {
  CreatePlayerClaimDto,
  RedeemPlayerClaimDto,
  UpdateOwnPlayerProfileDto,
} from "./dto/player-claim.dto";
import { UpdatePlayerDto } from "./dto/update-player.dto";
import { PlayersService } from "./players.service";

@Controller("players")
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.TEAM_CAPTAIN)
  @Post()
  create(@Body() dto: CreatePlayerDto) {
    return this.playersService.create(dto);
  }

  @Get()
  list() {
    return this.playersService.list();
  }

  @Get("search")
  search(@Query("q") q = "") {
    return this.playersService.search(q);
  }

  @Get("me")
  getOwnProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.playersService.getOwnProfile(user);
  }

  @Patch("me")
  updateOwnProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateOwnPlayerProfileDto,
  ) {
    return this.playersService.updateOwnProfile(user, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.TEAM_CAPTAIN)
  @Post(":playerId/claim-invite")
  createClaimInvite(
    @Param("playerId") playerId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePlayerClaimDto,
  ) {
    return this.playersService.createClaimInvite(playerId, user, dto);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @Post("claims/:claimId/approve")
  approveClaim(
    @Param("claimId") claimId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.playersService.approveClaim(claimId, user);
  }

  @Post("claims/redeem")
  redeemClaim(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RedeemPlayerClaimDto,
  ) {
    return this.playersService.redeemClaim(user, dto);
  }

  @Get("discover")
  discover(
    @Query("role") role?: string,
    @Query("battingStyle") battingStyle?: string,
    @Query("bowlingStyle") bowlingStyle?: string,
  ) {
    return this.playersService.discover({ role, battingStyle, bowlingStyle });
  }

  @Get(":playerId")
  get(
    @Param("playerId") playerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.playersService.get(playerId, user);
  }

  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.TEAM_CAPTAIN)
  @Patch(":playerId")
  update(@Param("playerId") playerId: string, @Body() dto: UpdatePlayerDto) {
    return this.playersService.update(playerId, dto);
  }

  @Get(":playerId/stats")
  stats(
    @Param("playerId") playerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.playersService.stats(playerId, user);
  }

  @Get(":playerId/matches")
  matches(
    @Param("playerId") playerId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query("cursor") cursor?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : undefined;
    return this.playersService.matches(playerId, user, {
      cursor,
      limit:
        parsedLimit !== undefined && Number.isFinite(parsedLimit)
          ? parsedLimit
          : undefined,
    });
  }
}
