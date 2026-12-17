import { Type } from "class-transformer";
import {
  IsEnum,
  IsUUID,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from "class-validator";
import { ExtrasType, WicketType } from "@prisma/client";

class WicketDto {
  @IsEnum(WicketType)
  type!: WicketType;

  @IsString()
  outPlayerId!: string;

  @IsOptional()
  @IsString()
  fielderId?: string;
}

export class ScoreBallDto {
  @IsUUID()
  commandId!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  expectedVersion?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  scoringEpoch?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  scorerEpoch?: number;

  @IsString()
  inningsId!: string;

  @IsString()
  strikerId!: string;

  @IsString()
  nonStrikerId!: string;

  @IsString()
  bowlerId!: string;

  @IsInt()
  @Min(0)
  @Max(6)
  runsBatter!: number;

  @IsOptional()
  @IsEnum(ExtrasType)
  extrasType?: ExtrasType | null;

  @IsInt()
  @Min(0)
  @Max(12)
  extrasRuns!: number;

  @IsOptional()
  @IsEnum(ExtrasType)
  associatedExtrasType?: ExtrasType | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(12)
  associatedExtrasRuns?: number;

  @IsOptional()
  @IsString()
  newBatterId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => WicketDto)
  wicket?: WicketDto | null;
}
