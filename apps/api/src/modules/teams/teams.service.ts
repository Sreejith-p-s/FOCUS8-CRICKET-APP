import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, UserRole } from "@prisma/client";

import { PrismaService } from "../../database/prisma.service";
import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import type { AddTeamPlayerDto } from "./dto/add-team-player.dto";
import type { CreateTeamDto } from "./dto/create-team.dto";
import type { UpdateTeamDto } from "./dto/update-team.dto";

const teamInclude = {
  players: {
    include: {
      player: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  },
} satisfies Prisma.TeamInclude;

@Injectable()
export class TeamsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthenticatedUser, dto: CreateTeamDto) {
    return this.prisma.team.create({
      data: {
        name: dto.name.trim(),
        createdById: user.id,
        ...this.teamCreateFields(dto),
      },
      include: teamInclude,
    });
  }

  async list(user: AuthenticatedUser) {
    const query: Prisma.TeamFindManyArgs = {
      include: teamInclude,
      orderBy: { createdAt: "desc" },
      take: 100,
    };

    if (user.role !== UserRole.SUPER_ADMIN) {
      query.where = { createdById: user.id };
    }

    return this.prisma.team.findMany(query);
  }

  async get(teamId: string, user: AuthenticatedUser) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: teamInclude,
    });

    if (!team) throw new NotFoundException("Team not found");
    this.assertCanManageTeam(user, team.createdById);
    return team;
  }

  async update(teamId: string, user: AuthenticatedUser, dto: UpdateTeamDto) {
    const team = await this.findTeamForMutation(teamId, user);

    return this.prisma.team.update({
      where: { id: team.id },
      data: this.teamUpdateFields(dto),
      include: teamInclude,
    });
  }

  async addPlayer(
    teamId: string,
    user: AuthenticatedUser,
    dto: AddTeamPlayerDto,
  ) {
    await this.findTeamForMutation(teamId, user);

    const player = await this.prisma.player.findUnique({
      where: { id: dto.playerId },
      select: { id: true },
    });

    if (!player) throw new NotFoundException("Player not found");

    const existing = await this.prisma.teamPlayer.findUnique({
      where: {
        teamId_playerId: {
          teamId,
          playerId: dto.playerId,
        },
      },
    });

    if (existing) {
      throw new ConflictException("Player already belongs to this team");
    }

    return this.prisma.teamPlayer.create({
      data: {
        teamId,
        playerId: dto.playerId,
        ...(dto.role ? { role: dto.role.trim() } : {}),
      },
      include: { player: true, team: true },
    });
  }

  async removePlayer(
    teamId: string,
    playerId: string,
    user: AuthenticatedUser,
  ) {
    await this.findTeamForMutation(teamId, user);

    const existing = await this.prisma.teamPlayer.findUnique({
      where: {
        teamId_playerId: {
          teamId,
          playerId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException("Player is not linked to this team");
    }

    await this.prisma.teamPlayer.delete({ where: { id: existing.id } });
    return { success: true };
  }

  private async findTeamForMutation(
    teamId: string,
    user: AuthenticatedUser,
  ): Promise<{ id: string; createdById: string }> {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, createdById: true },
    });

    if (!team) throw new NotFoundException("Team not found");
    this.assertCanManageTeam(user, team.createdById);
    return team;
  }

  private assertCanManageTeam(
    user: AuthenticatedUser,
    createdById: string,
  ): void {
    if (user.role === UserRole.SUPER_ADMIN) return;
    if (createdById === user.id) return;
    throw new ForbiddenException("No access to this team");
  }

  private teamCreateFields(
    dto: CreateTeamDto,
  ): Pick<Prisma.TeamUncheckedCreateInput, "shortName" | "logoUrl"> {
    return {
      ...(dto.shortName ? { shortName: dto.shortName.trim() } : {}),
      ...(dto.logoUrl ? { logoUrl: dto.logoUrl } : {}),
    };
  }

  private teamUpdateFields(dto: UpdateTeamDto): Prisma.TeamUpdateInput {
    return {
      ...(dto.name ? { name: dto.name.trim() } : {}),
      ...(dto.shortName ? { shortName: dto.shortName.trim() } : {}),
      ...(dto.logoUrl ? { logoUrl: dto.logoUrl } : {}),
    };
  }
}
