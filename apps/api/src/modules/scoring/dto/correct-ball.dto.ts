import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";

import { ScoreBallDto } from "./score-ball.dto";

export class CorrectBallDto extends ScoreBallDto {
  @IsString()
  targetEventId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;

  @IsOptional()
  @IsIn(["STRICT", "REALIGN_STRIKE"])
  resolutionMode?: "STRICT" | "REALIGN_STRIKE";
}
