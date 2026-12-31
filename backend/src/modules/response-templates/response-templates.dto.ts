import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

function parseBooleanQuery({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class ListResponseTemplatesQueryDto {
  @IsOptional()
  @Transform(parseBooleanQuery)
  @IsBoolean()
  includeInactive?: boolean;
}

export class CreateResponseTemplateDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  title: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body: string;
}

export class UpdateResponseTemplateDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
