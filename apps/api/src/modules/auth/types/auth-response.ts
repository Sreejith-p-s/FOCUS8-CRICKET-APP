import type { UserRole } from "@prisma/client";

export type AuthUserResponse = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

export type AuthResponse = {
  user: AuthUserResponse;
  tokens: AuthTokens;
};
