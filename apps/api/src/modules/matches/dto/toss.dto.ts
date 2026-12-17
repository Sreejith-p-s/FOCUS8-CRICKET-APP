import { IsEnum, IsString } from "class-validator";
import { TossDecision } from "@prisma/client";

export class TossDto {
  @IsString()
  tossWinnerId!: string;

  @IsEnum(TossDecision)
  tossDecision!: TossDecision;
}
