import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import type { Role } from '../../common/decorators/roles.decorator';
import { RealtimeService } from '../realtime/realtime.service';
import { ComplaintTypeItem } from './complaints.types';
import {
  CreateComplaintTypeDto,
  UpdateComplaintTypeDto,
} from './complaint-types.dto';

export type { ComplaintTypeItem };

const TYPE_NOT_FOUND_MESSAGE = 'Tipo de queja no encontrado';
const TYPE_DUPLICATE_MESSAGE = 'Ya existe un tipo de queja con ese nombre';
const TYPE_HAS_COMPLAINTS_MESSAGE =
  'El tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.';

const TYPE_SELECT = {
  id: true,
  name: true,
  active: true,
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === 'object' &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

@Injectable()
export class ComplaintTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async list(
    role: Role,
    includeInactive: boolean,
  ): Promise<ComplaintTypeItem[]> {
    const includeAll = role === 'ADMIN' && includeInactive;

    return this.prisma.complaintType.findMany({
      where: includeAll ? {} : { active: true },
      orderBy: { name: 'asc' },
      select: TYPE_SELECT,
    });
  }

  async create(dto: CreateComplaintTypeDto): Promise<ComplaintTypeItem> {
    const name = dto.name.trim();
    const existing = await this.prisma.complaintType.findUnique({
      where: { name },
    });
    if (existing) {
      throw new AppException(TYPE_DUPLICATE_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.CONFLICT,
      });
    }

    try {
      const created = await this.prisma.complaintType.create({
        data: { name },
        select: TYPE_SELECT,
      });
      this.realtime.emitToStaff('complaint-type.changed', {
        typeId: created.id,
        action: 'created',
      });
      return created;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new AppException(TYPE_DUPLICATE_MESSAGE, HttpStatus.CONFLICT, {
          code: ErrorCode.CONFLICT,
        });
      }
      throw error;
    }
  }

  async update(
    id: string,
    dto: UpdateComplaintTypeDto,
  ): Promise<ComplaintTypeItem> {
    const current = await this.prisma.complaintType.findUnique({
      where: { id },
    });
    if (!current) {
      throw new AppException(TYPE_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }

    const data: { name?: string; active?: boolean } = {};
    if (dto.name !== undefined) {
      const name = dto.name.trim();
      const duplicate = await this.prisma.complaintType.findUnique({
        where: { name },
      });
      if (duplicate && duplicate.id !== id) {
        throw new AppException(TYPE_DUPLICATE_MESSAGE, HttpStatus.CONFLICT, {
          code: ErrorCode.CONFLICT,
        });
      }
      data.name = name;
    }
    if (dto.active !== undefined) data.active = dto.active;

    try {
      const updated = await this.prisma.complaintType.update({
        where: { id },
        data,
        select: TYPE_SELECT,
      });
      this.realtime.emitToStaff('complaint-type.changed', {
        typeId: id,
        action: 'updated',
      });
      return updated;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new AppException(TYPE_DUPLICATE_MESSAGE, HttpStatus.CONFLICT, {
          code: ErrorCode.CONFLICT,
        });
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    const current = await this.prisma.complaintType.findUnique({
      where: { id },
    });
    if (!current) {
      throw new AppException(TYPE_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }

    const complaintsCount = await this.prisma.complaint.count({
      where: { typeId: id },
    });
    if (complaintsCount > 0) {
      throw new AppException(TYPE_HAS_COMPLAINTS_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.CONFLICT,
      });
    }

    await this.prisma.complaintType.delete({ where: { id } });
    this.realtime.emitToStaff('complaint-type.changed', {
      typeId: id,
      action: 'deleted',
    });
  }
}
