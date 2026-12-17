import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { User, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomInt, randomUUID } from "crypto";

import { PrismaService } from "../../database/prisma.service";
import type { AuthStartDto } from "./dto/auth-start.dto";
import type { AuthVerifyDto } from "./dto/auth-verify.dto";
import type { LoginDto } from "./dto/login.dto";
import type { RegisterDto } from "./dto/register.dto";
import type {
  AuthResponse,
  AuthTokens,
  AuthUserResponse,
} from "./types/auth-response";

type RefreshTokenPayload = {
  sub: string;
  email: string;
  role: UserRole;
};

@Injectable()
export class AuthService {
  private readonly accessTokenExpiresIn = "15m";
  private readonly refreshTokenExpiresIn = "7d";

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException("Email is already registered");
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email: dto.email.toLowerCase(),
        passwordHash,
        role: dto.role ?? UserRole.ORGANIZER,
      },
    });

    return {
      user: this.toUserResponse(user),
      tokens: await this.issueTokens(user),
    };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException("Invalid email or password");
    }

    return {
      user: this.toUserResponse(user),
      tokens: await this.issueTokens(user),
    };
  }

  async startChallenge(dto: AuthStartDto): Promise<{
    challengeId: string;
    channel: "PHONE" | "EMAIL";
    maskedContact: string;
    expiresAt: string;
    devPreviewCode?: string;
  }> {
    const contact = this.normalizeContact(dto.channel, dto.contact);
    const code = String(randomInt(100000, 1000000));
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    let challenge;
    if (dto.challengeId) {
      const existing = await this.prisma.authChallenge.findUnique({
        where: { id: dto.challengeId },
      });
      if (!existing || existing.consumedAt || existing.contact !== contact) {
        throw new BadRequestException("Invalid challenge for resend");
      }
      if (existing.resendCount >= 3) {
        throw new HttpException(
          "Resend limit reached for this challenge",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      challenge = await this.prisma.authChallenge.update({
        where: { id: existing.id },
        data: {
          codeHash,
          expiresAt,
          attempts: 0,
          resendCount: existing.resendCount + 1,
        },
      });
    } else {
      challenge = await this.prisma.authChallenge.create({
        data: {
          channel: dto.channel,
          contact,
          codeHash,
          expiresAt,
        },
      });
    }

    const isProd = this.config.get<string>("NODE_ENV") === "production";
    return {
      challengeId: challenge.id,
      channel: dto.channel,
      maskedContact: this.maskContact(dto.channel, contact),
      expiresAt: challenge.expiresAt.toISOString(),
      ...(isProd ? {} : { devPreviewCode: code }),
    };
  }

  async verifyChallenge(dto: AuthVerifyDto): Promise<AuthResponse> {
    const challenge = await this.prisma.authChallenge.findUnique({
      where: { id: dto.challengeId },
    });

    if (!challenge || challenge.consumedAt) {
      throw new UnauthorizedException("Invalid or already used challenge");
    }
    if (challenge.expiresAt <= new Date()) {
      throw new UnauthorizedException("Verification challenge expired");
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      throw new HttpException(
        "Maximum verification attempts exceeded",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const matches = await bcrypt.compare(dto.code.trim(), challenge.codeHash);
    if (!matches) {
      await this.prisma.authChallenge.update({
        where: { id: challenge.id },
        data: { attempts: challenge.attempts + 1 },
      });
      throw new UnauthorizedException("Invalid verification code");
    }

    const provider = challenge.channel === "PHONE" ? "PHONE_OTP" : "EMAIL_OTP";
    const subject = challenge.contact;

    const user = await this.prisma.$transaction(async (client) => {
      await client.authChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      });

      const existingIdentity = await client.authIdentity.findUnique({
        where: { provider_subject: { provider, subject } },
        include: { user: true },
      });
      if (existingIdentity) {
        return existingIdentity.user;
      }

      let targetUser =
        challenge.channel === "EMAIL"
          ? await client.user.findUnique({ where: { email: subject } })
          : await client.user.findFirst({ where: { phone: subject } });

      if (!targetUser) {
        const syntheticEmail =
          challenge.channel === "EMAIL"
            ? subject
            : `phone_${subject.replace(/[^a-zA-Z0-9]/g, "")}_${randomUUID().slice(0, 6)}@local.focus`;
        targetUser = await client.user.create({
          data: {
            name:
              dto.name?.trim() ||
              `Player ${this.maskContact(challenge.channel as "PHONE" | "EMAIL", subject)}`,
            email: syntheticEmail,
            phone: challenge.channel === "PHONE" ? subject : null,
            passwordHash: await bcrypt.hash(randomUUID(), 10),
            role: UserRole.PLAYER,
          },
        });
      }

      await client.authIdentity.create({
        data: {
          userId: targetUser.id,
          provider,
          subject,
          verifiedContact: subject,
        },
      });

      await client.auditLog.create({
        data: {
          actorUserId: targetUser.id,
          action: "AUTH_OTP_VERIFIED",
          entityType: "User",
          entityId: targetUser.id,
          after: {
            provider,
            maskedContact: this.maskContact(
              challenge.channel as "PHONE" | "EMAIL",
              subject,
            ),
          },
        },
      });

      return targetUser;
    });

    return {
      user: this.toUserResponse(user),
      tokens: await this.issueTokens(user),
    };
  }

  private normalizeContact(channel: "PHONE" | "EMAIL", raw: string): string {
    const trimmed = raw.trim();
    if (channel === "EMAIL") {
      if (!trimmed.includes("@")) {
        throw new BadRequestException("Valid email address required");
      }
      return trimmed.toLowerCase();
    }
    const digits = trimmed.replace(/[\s\-()]/g, "");
    if (digits.length < 7) {
      throw new BadRequestException("Valid phone number required");
    }
    return digits;
  }

  private maskContact(channel: "PHONE" | "EMAIL", contact: string): string {
    if (channel === "EMAIL") {
      const [local, domain] = contact.split("@");
      return `${(local ?? "").slice(0, 2)}***@${domain ?? ""}`;
    }
    return `***${contact.slice(-4)}`;
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    const payload = await this.verifyRefreshToken(refreshToken);
    const tokenId = this.decodeTokenId(refreshToken);

    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { id: tokenId },
      include: { user: true },
    });

    if (
      !storedToken ||
      storedToken.revokedAt ||
      storedToken.expiresAt <= new Date() ||
      storedToken.userId !== payload.sub
    ) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    const tokenMatches = await bcrypt.compare(
      refreshToken,
      storedToken.tokenHash,
    );

    if (!tokenMatches) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    const tokens = await this.issueTokens(storedToken.user);

    await this.prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: {
        revokedAt: new Date(),
        replacedBy: this.decodeTokenId(tokens.refreshToken),
      },
    });

    return {
      user: this.toUserResponse(storedToken.user),
      tokens,
    };
  }

  async logout(userId: string, refreshToken: string): Promise<void> {
    const tokenId = this.decodeTokenId(refreshToken);
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { id: tokenId },
      select: { userId: true, revokedAt: true },
    });

    if (!storedToken || storedToken.userId !== userId) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    if (!storedToken.revokedAt) {
      await this.prisma.refreshToken.update({
        where: { id: tokenId },
        data: { revokedAt: new Date() },
      });
    }
  }

  async me(userId: string): Promise<AuthUserResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException("User no longer exists");
    }

    return this.toUserResponse(user);
  }

  private async issueTokens(user: User): Promise<AuthTokens> {
    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        id: user.id,
        email: user.email,
        role: user.role,
      },
      {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        expiresIn: this.accessTokenExpiresIn,
      },
    );

    const refreshTokenId = randomUUID();
    const refreshToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
      } satisfies RefreshTokenPayload,
      {
        secret: this.config.getOrThrow<string>("JWT_REFRESH_SECRET"),
        expiresIn: this.refreshTokenExpiresIn,
        jwtid: refreshTokenId,
      },
    );

    await this.prisma.refreshToken.create({
      data: {
        id: refreshTokenId,
        userId: user.id,
        tokenHash: await bcrypt.hash(refreshToken, 12),
        expiresAt: this.refreshExpiryDate(),
      },
    });

    return { accessToken, refreshToken };
  }

  private async verifyRefreshToken(
    refreshToken: string,
  ): Promise<RefreshTokenPayload> {
    try {
      return await this.jwtService.verifyAsync<RefreshTokenPayload>(
        refreshToken,
        {
          secret: this.config.getOrThrow<string>("JWT_REFRESH_SECRET"),
        },
      );
    } catch {
      throw new UnauthorizedException("Invalid refresh token");
    }
  }

  private decodeTokenId(token: string): string {
    const decoded = this.jwtService.decode<{ jti?: string }>(token);
    if (!decoded?.jti) {
      throw new UnauthorizedException("Invalid refresh token");
    }
    return decoded.jti;
  }

  private refreshExpiryDate(): Date {
    const date = new Date();
    date.setDate(date.getDate() + 7);
    return date;
  }

  private toUserResponse(user: User): AuthUserResponse {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
  }
}
