import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class UpdateSettingsDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  orgName?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @ValidateIf((_o: UpdateSettingsDto, value: unknown) => value !== '')
  @IsEmail()
  supportEmail?: string;
}
