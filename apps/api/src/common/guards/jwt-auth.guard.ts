import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";

import { IS_PUBLIC_ROUTE_KEY } from "../decorators/public-route.decorator";
import type {
  AuthenticatedRequest,
  AuthenticatedUser,
} from "../types/authenticated-request";

type AccessTokenPayload = AuthenticatedUser & {
  sub: string;
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearerToken(request);

    if (isPublic) {
      if (token) {
        try {
          const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
            token,
            { secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET") },
          );
          request.user = {
            id: payload.sub,
            email: payload.email,
            role: payload.role,
          };
        } catch {
          // Optional token on public route; proceed as anonymous viewer.
        }
      }
      return true;
    }

    if (!token) {
      throw new UnauthorizedException("Missing bearer token");
    }

    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
        token,
        {
          secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        },
      );

      request.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
      };

      return true;
    } catch {
      throw new UnauthorizedException("Invalid or expired access token");
    }
  }

  private extractBearerToken(request: AuthenticatedRequest): string | null {
    const header = request.headers.authorization;
    if (!header) return null;
    const [scheme, token] = header.split(" ");
    return scheme === "Bearer" && token ? token : null;
  }
}
