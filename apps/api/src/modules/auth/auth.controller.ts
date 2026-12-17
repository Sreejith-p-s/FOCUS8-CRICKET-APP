import { Body, Controller, Get, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { PublicRoute } from "../../common/decorators/public-route.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-request";
import { AuthService } from "./auth.service";
import { AuthStartDto } from "./dto/auth-start.dto";
import { AuthVerifyDto } from "./dto/auth-verify.dto";
import { LoginDto } from "./dto/login.dto";
import { LogoutDto } from "./dto/logout.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { RegisterDto } from "./dto/register.dto";
import type { AuthResponse, AuthUserResponse } from "./types/auth-response";

@Throttle({ default: { limit: 20, ttl: 60_000 } })
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @PublicRoute()
  @Post("start")
  async start(@Body() dto: AuthStartDto) {
    return this.authService.startChallenge(dto);
  }

  @PublicRoute()
  @Post("verify")
  async verify(@Body() dto: AuthVerifyDto): Promise<AuthResponse> {
    return this.authService.verifyChallenge(dto);
  }

  @PublicRoute()
  @Post("register")
  async register(@Body() dto: RegisterDto): Promise<AuthResponse> {
    return this.authService.register(dto);
  }

  @PublicRoute()
  @Post("login")
  async login(@Body() dto: LoginDto): Promise<AuthResponse> {
    return this.authService.login(dto);
  }

  @PublicRoute()
  @Post("refresh")
  async refresh(@Body() dto: RefreshTokenDto): Promise<AuthResponse> {
    return this.authService.refresh(dto.refreshToken);
  }

  @Post("logout")
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: LogoutDto,
  ): Promise<{ success: true }> {
    await this.authService.logout(user.id, dto.refreshToken);
    return { success: true };
  }

  @Get("me")
  async me(@CurrentUser() user: AuthenticatedUser): Promise<AuthUserResponse> {
    return this.authService.me(user.id);
  }
}
