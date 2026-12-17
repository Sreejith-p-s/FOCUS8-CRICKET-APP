import { IsOptional, IsString, MaxLength } from "class-validator";

export class AddTeamPlayerDto {
  @IsString()
  playerId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  role?: string;
}
