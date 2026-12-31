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
  IsBoolean,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  Min,
  Max,
  MinLength,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import {
  CancelReason,
  ComplaintStatus,
  Priority,
} from '../../../generated/client';
import { PaginationDto } from '../../common/dto/pagination.dto';

const COMPLAINT_SORTS = [
  'createdAt',
  'updatedAt',
  'priority',
  'dueAt',
  'status',
];

function parseBooleanQuery({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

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
  @IsUUID()
  createdById?: string;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @Transform(parseBooleanQuery)
  @IsBoolean()
  unassigned?: boolean;

  @IsOptional()
  @Transform(parseBooleanQuery)
  @IsBoolean()
  overdue?: boolean;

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
  @IsIn(COMPLAINT_SORTS)
  sort?: string;
}

export class ListAssignedQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(ComplaintStatus)
  status?: ComplaintStatus;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @Transform(parseBooleanQuery)
  @IsBoolean()
  overdue?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsIn(COMPLAINT_SORTS)
  sort?: string;
}

export class AnalyticsQueryDto {
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  days?: number;
}

export class AssignComplaintDto {
  @IsUUID()
  assignedToId: string;
}

export class UpdateComplaintStatusDto {
  @IsEnum(ComplaintStatus)
  status: ComplaintStatus;
}

export class UpdateComplaintDto {
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsUUID()
  typeId?: string;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;
}

export class DuplicateComplaintDto {
  @IsUUID()
  duplicateOfId: string;
}

export class BulkIdsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  ids: string[];
}

export class BulkAssignComplaintsDto extends BulkIdsDto {
  @IsUUID()
  assignedToId: string;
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

export class CancelComplaintDto {
  @IsEnum(CancelReason)
  reason: CancelReason;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
