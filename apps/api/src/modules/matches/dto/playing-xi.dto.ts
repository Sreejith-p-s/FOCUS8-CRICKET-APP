import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

class PlayingXiPlayerDto {
  @IsString()
  playerId!: string;

  @IsString()
  teamId!: string;

  @IsOptional()
  @IsString()
  role?: string;
}

export class PlayingXiDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(22)
  @ValidateNested({ each: true })
  @Type(() => PlayingXiPlayerDto)
  players!: PlayingXiPlayerDto[];
}
