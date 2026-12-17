import { IsInt, IsOptional, Min } from "class-validator";

export class UndoBallDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  expectedVersion?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  scorerEpoch?: number;
}
