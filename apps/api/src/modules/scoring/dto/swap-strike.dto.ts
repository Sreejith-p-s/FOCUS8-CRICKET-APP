import { IsOptional, IsString, MaxLength } from "class-validator";

export class SwapStrikeDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}
