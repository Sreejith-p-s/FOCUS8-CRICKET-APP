import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from "class-validator";
import { UserRole } from "@prisma/client";

const allowedSelfRegisterRoles = [
  UserRole.ORGANIZER,
  UserRole.SCORER,
  UserRole.PLAYER,
] as const;

export class RegisterDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsIn(allowedSelfRegisterRoles)
  role?: (typeof allowedSelfRegisterRoles)[number];
}
