import { IsOptional, IsString, MaxLength } from "class-validator";

export class MatchReasonDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}
