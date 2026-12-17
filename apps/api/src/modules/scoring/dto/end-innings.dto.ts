import { IsInt, IsOptional, IsString, MaxLength, Min } from "class-validator";

export class EndInningsDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  expectedVersion?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  scorerEpoch?: number;
}
