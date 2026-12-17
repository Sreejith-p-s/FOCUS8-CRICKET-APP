import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

export class CreatePlayerClaimDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  intendedContact?: string;

  @IsOptional()
  @IsBoolean()
  requiresReview?: boolean;
}

export class RedeemPlayerClaimDto {
  @IsString()
  @MinLength(8)
  inviteToken!: string;
}

export class UpdateOwnPlayerProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  photoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  battingStyle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  bowlingStyle?: string;
}
