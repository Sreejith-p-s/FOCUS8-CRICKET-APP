import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { ClaimStatus, Prisma } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";

import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { PrismaService } from "../../database/prisma.service";
import {
  canViewPlayerMatch,
  sanitizePlayerProfile,
  StatsService,
} from "../stats/stats.service";
import type { CreatePlayerDto } from "./dto/create-player.dto";
import type {
  CreatePlayerClaimDto,
  RedeemPlayerClaimDto,
  UpdateOwnPlayerProfileDto,
} from "./dto/player-claim.dto";
import type { UpdatePlayerDto } from "./dto/update-player.dto";

const playerInclude = {
  teams: {
    include: {
      team: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  },
  careerStats: true,
} satisfies Prisma.PlayerInclude;

@Injectable()
export class PlayersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly statsService?: StatsService,
  ) {}

  async create(dto: CreatePlayerDto) {
    if (dto.phone) {
      const existing = await this.prisma.player.findFirst({
        where: { phone: dto.phone },
        select: { id: true },
      });

      if (existing) {
        throw new ConflictException("A player with this phone already exists");
      }
    }

    return this.prisma.player.create({
      data: {
        name: dto.name.trim(),
        ...this.playerCreateFields(dto),
      },
      include: playerInclude,
    });
  }

  async list() {
    const players = await this.prisma.player.findMany({
      include: playerInclude,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return players.map((p) => this.stripPrivateFields(p));
  }

  async search(query: string) {
    const q = query.trim().toLowerCase();
    const players = await this.prisma.player.findMany({
      include: playerInclude,
      orderBy: { name: "asc" },
      take: 100,
    });
    return players
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.phone ? p.phone.toLowerCase().includes(q) : false),
      )
      .slice(0, 30)
      .map((p) => this.stripPrivateFields(p));
  }

  async get(playerId: string, viewer?: AuthenticatedUser | null) {
    const player = await this.prisma.player.findUnique({
      where: { id: playerId },
      include: playerInclude,
    });

    if (!player) throw new NotFoundException("Player not found");
    return sanitizePlayerProfile(player, viewer);
  }

  async getOwnProfile(user: AuthenticatedUser) {
    const player = await this.prisma.player.findUnique({
      where: { claimedByUserId: user.id },
      include: playerInclude,
    });
    if (!player) throw new NotFoundException("No claimed player profile found");
    return player;
  }

  async updateOwnProfile(
    user: AuthenticatedUser,
    dto: UpdateOwnPlayerProfileDto,
  ) {
    const player = await this.prisma.player.findUnique({
      where: { claimedByUserId: user.id },
    });
    if (!player) {
      throw new NotFoundException(
        "No claimed player profile linked to your account",
      );
    }
    return this.prisma.player.update({
      where: { id: player.id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.photoUrl !== undefined
          ? { photoUrl: dto.photoUrl || null }
          : {}),
        ...(dto.battingStyle !== undefined
          ? { battingStyle: dto.battingStyle.trim() || null }
          : {}),
        ...(dto.bowlingStyle !== undefined
          ? { bowlingStyle: dto.bowlingStyle.trim() || null }
          : {}),
      },
      include: playerInclude,
    });
  }

  async createClaimInvite(
    playerId: string,
    user: AuthenticatedUser,
    dto: CreatePlayerClaimDto,
  ) {
    const player = await this.prisma.player.findUnique({
      where: { id: playerId },
    });
    if (!player) throw new NotFoundException("Player not found");
    if (player.isClaimed || player.claimedByUserId) {
      throw new ConflictException("Player profile is already claimed");
    }

    const inviteToken = randomBytes(24).toString("hex");
    const tokenHash = this.hashToken(inviteToken);
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const intendedContact = dto.intendedContact?.trim() || player.phone || null;
    const requiresReview = dto.requiresReview ?? !intendedContact;

    const claim = await this.prisma.$transaction(async (client) => {
      const created = await client.playerClaim.create({
        data: {
          playerId,
          tokenHash,
          intendedContact,
          requiresReview,
          status: ClaimStatus.PENDING,
          expiresAt,
          createdById: user.id,
        },
      });
      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "CREATE_PLAYER_CLAIM_INVITE",
          entityType: "PlayerClaim",
          entityId: created.id,
          after: {
            playerId,
            requiresReview,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });
      return created;
    });

    return {
      claimId: claim.id,
      playerId,
      inviteToken,
      requiresReview: claim.requiresReview,
      expiresAt: claim.expiresAt.toISOString(),
    };
  }

  async approveClaim(claimId: string, user: AuthenticatedUser) {
    const claim = await this.prisma.playerClaim.findUnique({
      where: { id: claimId },
    });
    if (!claim) throw new NotFoundException("Claim not found");
    if (claim.status === ClaimStatus.REDEEMED) {
      throw new ConflictException("Claim is already redeemed");
    }
    const updated = await this.prisma.$transaction(async (client) => {
      const res = await client.playerClaim.update({
        where: { id: claimId },
        data: {
          status: ClaimStatus.APPROVED,
          requiresReview: false,
          reviewedById: user.id,
        },
      });
      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "APPROVE_PLAYER_CLAIM",
          entityType: "PlayerClaim",
          entityId: claimId,
          after: { playerId: claim.playerId, status: ClaimStatus.APPROVED },
        },
      });
      return res;
    });
    return updated;
  }

  async redeemClaim(user: AuthenticatedUser, dto: RedeemPlayerClaimDto) {
    const tokenHash = this.hashToken(dto.inviteToken.trim());

    return this.prisma.$transaction(async (client) => {
      const claim = await client.playerClaim.findUnique({
        where: { tokenHash },
        include: { player: true },
      });
      if (!claim) {
        throw new NotFoundException("Invalid claim invite token");
      }
      if (
        claim.status === ClaimStatus.REDEEMED ||
        claim.status === ClaimStatus.REVOKED ||
        claim.status === ClaimStatus.EXPIRED
      ) {
        throw new ConflictException(
          `Claim invite is ${claim.status.toLowerCase()}`,
        );
      }
      if (claim.expiresAt <= new Date()) {
        await client.playerClaim.update({
          where: { id: claim.id },
          data: { status: ClaimStatus.EXPIRED },
        });
        throw new BadRequestException("Claim invite has expired");
      }
      if (claim.requiresReview && claim.status !== ClaimStatus.APPROVED) {
        throw new ForbiddenException(
          "Claim requires organizer review and approval before redemption",
        );
      }
      if (claim.player.isClaimed || claim.player.claimedByUserId) {
        throw new ConflictException("Player profile is already claimed");
      }

      const existingOwned = await client.player.findUnique({
        where: { claimedByUserId: user.id },
        select: { id: true },
      });
      if (existingOwned) {
        throw new ConflictException(
          "User already owns a claimed player profile",
        );
      }

      if (claim.intendedContact && claim.status !== ClaimStatus.APPROVED) {
        const dbUser = await client.user.findUnique({
          where: { id: user.id },
          include: { authIdentities: true },
        });
        const contacts = new Set(
          [
            dbUser?.email?.toLowerCase(),
            dbUser?.phone,
            ...(dbUser?.authIdentities.map((i) => i.verifiedContact) ?? []),
          ].filter(Boolean),
        );
        if (
          !contacts.has(claim.intendedContact.trim().toLowerCase()) &&
          !contacts.has(claim.intendedContact.trim())
        ) {
          throw new ForbiddenException(
            "Verified identity does not match the intended claim contact",
          );
        }
      }

      const updatedPlayer = await client.player.update({
        where: { id: claim.playerId },
        data: {
          isClaimed: true,
          claimedByUserId: user.id,
        },
        include: playerInclude,
      });

      await client.playerClaim.update({
        where: { id: claim.id },
        data: {
          status: ClaimStatus.REDEEMED,
          redeemedByUserId: user.id,
          redeemedAt: new Date(),
        },
      });

      await client.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "PLAYER_CLAIM_REDEEMED",
          entityType: "Player",
          entityId: claim.playerId,
          after: {
            claimId: claim.id,
            claimedByUserId: user.id,
            rolePreserved: user.role,
          },
        },
      });

      return this.stripPrivateFields(updatedPlayer);
    });
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private stripPrivateFields<T extends { phone?: string | null }>(
    player: T,
  ): Omit<T, "phone"> {
    const rest = { ...player };
    delete rest.phone;
    return rest;
  }

  async update(playerId: string, dto: UpdatePlayerDto) {
    await this.ensurePlayerExists(playerId);

    if (dto.phone) {
      const existing = await this.prisma.player.findFirst({
        where: {
          phone: dto.phone,
          NOT: { id: playerId },
        },
        select: { id: true },
      });

      if (existing) {
        throw new ConflictException("A player with this phone already exists");
      }
    }

    return this.prisma.player.update({
      where: { id: playerId },
      data: this.playerUpdateFields(dto),
      include: playerInclude,
    });
  }

  async stats(playerId: string, viewer?: AuthenticatedUser | null) {
    if (this.statsService) {
      return this.statsService.getPlayerCareerAndHistory(playerId, viewer);
    }
    await this.ensurePlayerExists(playerId);

    const [careerStats, matchStats] = await Promise.all([
      this.prisma.playerCareerStats.findUnique({ where: { playerId } }),
      this.prisma.playerMatchStats.findMany({
        where: { playerId, isStale: false },
        orderBy: { generatedAt: "desc" },
      }),
    ]);

    return { careerStats, matchStats };
  }

  async matches(
    playerId: string,
    viewer?: AuthenticatedUser | null,
    options?: { cursor?: string | undefined; limit?: number | undefined },
  ) {
    if (this.statsService) {
      const profile = await this.statsService.getPlayerCareerAndHistory(
        playerId,
        viewer,
        options,
      );
      return {
        items: profile.matchStats,
        livePerformances: profile.livePerformances,
        nextCursor: profile.nextCursor,
      };
    }

    await this.ensurePlayerExists(playerId);

    const rows = await this.prisma.matchPlayer.findMany({
      where: { playerId },
      include: {
        match: true,
        team: true,
      },
      orderBy: [{ match: { createdAt: "desc" } }, { matchId: "desc" }],
    });

    const permitted = rows.filter((r) => canViewPlayerMatch(r.match, viewer));
    return {
      items: permitted,
      livePerformances: [],
      nextCursor: null,
    };
  }

  private async ensurePlayerExists(playerId: string): Promise<void> {
    const player = await this.prisma.player.findUnique({
      where: { id: playerId },
      select: { id: true },
    });

    if (!player) throw new NotFoundException("Player not found");
  }

  private playerCreateFields(
    dto: CreatePlayerDto,
  ): Pick<
    Prisma.PlayerCreateInput,
    "phone" | "photoUrl" | "battingStyle" | "bowlingStyle"
  > {
    return {
      ...(dto.phone ? { phone: dto.phone.trim() } : {}),
      ...(dto.photoUrl ? { photoUrl: dto.photoUrl } : {}),
      ...(dto.battingStyle ? { battingStyle: dto.battingStyle.trim() } : {}),
      ...(dto.bowlingStyle ? { bowlingStyle: dto.bowlingStyle.trim() } : {}),
    };
  }

  private playerUpdateFields(dto: UpdatePlayerDto): Prisma.PlayerUpdateInput {
    return {
      ...(dto.name ? { name: dto.name.trim() } : {}),
      ...(dto.phone ? { phone: dto.phone.trim() } : {}),
      ...(dto.photoUrl ? { photoUrl: dto.photoUrl } : {}),
      ...(dto.battingStyle ? { battingStyle: dto.battingStyle.trim() } : {}),
      ...(dto.bowlingStyle ? { bowlingStyle: dto.bowlingStyle.trim() } : {}),
    };
  }

  async discover(filters: {
    role?: string | undefined;
    battingStyle?: string | undefined;
    bowlingStyle?: string | undefined;
  }) {
    return this.prisma.player.findMany({
      where: {
        ...(filters.battingStyle
          ? { battingStyle: { contains: filters.battingStyle } }
          : {}),
        ...(filters.bowlingStyle
          ? { bowlingStyle: { contains: filters.bowlingStyle } }
          : {}),
      },
      select: {
        id: true,
        name: true,
        photoUrl: true,
        battingStyle: true,
        bowlingStyle: true,
        careerStats: true,
      },
      orderBy: { name: "asc" },
      take: 50,
    });
  }
}
