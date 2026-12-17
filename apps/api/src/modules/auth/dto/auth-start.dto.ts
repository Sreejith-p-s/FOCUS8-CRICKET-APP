import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

export class AuthStartDto {
  @IsIn(["PHONE", "EMAIL"])
  channel!: "PHONE" | "EMAIL";

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  contact!: string;

  @IsOptional()
  @IsString()
  challengeId?: string;
}
