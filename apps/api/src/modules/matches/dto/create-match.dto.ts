import { MatchVisibility } from "@prisma/client";
import {
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export class CreateMatchDto {
  @IsString()
  teamAId!: string;

  @IsString()
  teamBId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  venue?: string;

  @IsInt()
  @Min(1)
  @Max(50)
  overs!: number;

  @IsString()
  @MaxLength(40)
  matchType!: string;

  @IsOptional()
  @IsEnum(MatchVisibility)
  visibility?: MatchVisibility;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  leagueId?: string;

  @IsOptional()
  @IsObject()
  rulesProfile?: Record<string, unknown>;
}
