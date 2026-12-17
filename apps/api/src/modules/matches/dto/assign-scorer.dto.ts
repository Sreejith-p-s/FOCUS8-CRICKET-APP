import { IsString } from "class-validator";

export class AssignScorerDto {
  @IsString()
  scorerId!: string;
}
