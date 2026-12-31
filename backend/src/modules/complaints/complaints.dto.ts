import {
  IsInt,
  IsOptional,
  IsIn,
  IsString,
  MaxLength,
  IsEnum,
  IsUUID,
  IsISO8601,
  IsNumber,
  Min,
  Max,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ComplaintStatus } from '../../../generated/client';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class CreateComplaintDto {
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description: string;

  @IsUUID()
  typeId: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  locationLat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  locationLon?: number;
}

export class ListComplaintsQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(ComplaintStatus)
  status?: ComplaintStatus;

  @IsOptional()
  @IsUUID()
  typeId?: string;

  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  @IsOptional()
  @IsIn(['createdAt', 'updatedAt'])
  sort?: string;
}

export class ListAssignedQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(ComplaintStatus)
  status?: ComplaintStatus;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsIn(['createdAt', 'updatedAt'])
  sort?: string;
}

export class AssignComplaintDto {
  @IsUUID()
  assignedToId: string;
}

export class UpdateComplaintStatusDto {
  @IsEnum(ComplaintStatus)
  status: ComplaintStatus;
}

export class CreateResponseDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  response: string;
}

export class CreateMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body: string;
}

export class RateComplaintDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}
