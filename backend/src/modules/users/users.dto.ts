import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import {
  PASSWORD_POLICY,
  PASSWORD_POLICY_MESSAGE,
} from '../../common/security/password-policy';
import type { Role } from '../../common/decorators/roles.decorator';

const ALL_ROLES: Role[] = ['ADMIN', 'SUPPORT', 'SE', 'CIUDADANO'];
const EMPLOYEE_ROLES: Role[] = ['ADMIN', 'SUPPORT', 'SE'];

function parseBooleanQuery({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class ListUsersQueryDto extends PaginationDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsIn(ALL_ROLES)
  role?: Role;

  @IsOptional()
  @Transform(parseBooleanQuery)
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Transform(parseBooleanQuery)
  @IsBoolean()
  deleted?: boolean;
}

export class CreateUserDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  lastname: string;

  @IsString()
  @Matches(/^\d{5,10}$/, {
    message: 'La cédula debe tener solo dígitos, entre 5 y 10',
  })
  ci: string;

  @IsEmail()
  email: string;

  @IsString()
  @Matches(PASSWORD_POLICY, { message: PASSWORD_POLICY_MESSAGE })
  password: string;

  @IsIn(EMPLOYEE_ROLES)
  role: Role;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  lastname?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsIn(ALL_ROLES)
  role?: Role;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
