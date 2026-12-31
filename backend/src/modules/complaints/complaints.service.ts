import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/client';
import type { ComplaintStatus } from '../../../generated/client';
import { PrismaService } from '../../config/prisma.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { Paginated, paginatedMeta } from '../../common/dto/pagination.dto';
import { escapeLike } from '../../common/utils/like.util';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import {
  CreateComplaintDto,
  ListAssignedQueryDto,
  ListComplaintsQueryDto,
} from './complaints.dto';
import {
  ComplaintDetail,
  ComplaintListItem,
  ComplaintResponseItem,
  ComplaintStats,
  MyResponseItem,
} from './complaints.types';

const COMPLAINT_NOT_FOUND_MESSAGE = 'Queja no encontrada';
const TYPE_INACTIVE_MESSAGE = 'El tipo de queja no existe o está inactivo';
const INVALID_DATE_RANGE_MESSAGE = 'El rango de fechas no es válido';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const complaintListSelect = {
  id: true,
  description: true,
  status: true,
  type: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true, lastname: true } },
  assignedTo: { select: { id: true, name: true, lastname: true } },
  locationLat: true,
  locationLon: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ComplaintSelect;

const complaintAdminListSelect = {
  ...complaintListSelect,
  _count: { select: { responses: true } },
} satisfies Prisma.ComplaintSelect;

const complaintDetailSelect = {
  ...complaintListSelect,
  createdById: true,
  assignedToId: true,
  responses: {
    select: {
      id: true,
      response: true,
      createdAt: true,
      createdBy: { select: { id: true, name: true, lastname: true } },
    },
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.ComplaintSelect;

const myResponseSelect = {
  id: true,
  response: true,
  createdAt: true,
  createdBy: { select: { id: true, name: true, lastname: true } },
  complaint: {
    select: {
      id: true,
      description: true,
      status: true,
      type: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.ComplaintResponseSelect;

interface UserRef {
  id: string;
  name: string;
  lastname: string;
}

interface ComplaintListRow {
  id: string;
  description: string;
  status: ComplaintStatus;
  type: { id: string; name: string };
  createdBy: UserRef;
  assignedTo: UserRef | null;
  locationLat: number | null;
  locationLon: number | null;
  createdAt: Date;
  updatedAt: Date;
  _count?: { responses: number };
}

interface ComplaintDetailRow extends ComplaintListRow {
  createdById: string;
  assignedToId: string | null;
  responses: Array<{
    id: string;
    response: string;
    createdAt: Date;
    createdBy: UserRef;
  }>;
}

interface ResponseRow {
  id: string;
  response: string;
  createdAt: Date;
  createdBy: UserRef;
  complaint: {
    id: string;
    description: string;
    status: ComplaintStatus;
    type: { id: string; name: string };
  };
}

function toListItem(row: ComplaintListRow): ComplaintListItem {
  const item: ComplaintListItem = {
    id: row.id,
    description: row.description,
    status: row.status,
    type: { id: row.type.id, name: row.type.name },
    createdBy: {
      id: row.createdBy.id,
      name: row.createdBy.name,
      lastname: row.createdBy.lastname,
    },
    assignedTo: row.assignedTo
      ? {
          id: row.assignedTo.id,
          name: row.assignedTo.name,
          lastname: row.assignedTo.lastname,
        }
      : null,
    locationLat: row.locationLat ?? null,
    locationLon: row.locationLon ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (row._count !== undefined) {
    item.responsesCount = row._count.responses;
  }
  return item;
}

function toResponseItem(row: {
  id: string;
  response: string;
  createdAt: Date;
  createdBy: UserRef;
}): ComplaintResponseItem {
  return {
    id: row.id,
    response: row.response,
    createdAt: row.createdAt,
    createdBy: {
      id: row.createdBy.id,
      name: row.createdBy.name,
      lastname: row.createdBy.lastname,
    },
  };
}

function toMyResponseItem(row: ResponseRow): MyResponseItem {
  return {
    id: row.id,
    response: row.response,
    createdAt: row.createdAt,
    createdBy: {
      id: row.createdBy.id,
      name: row.createdBy.name,
      lastname: row.createdBy.lastname,
    },
    complaint: {
      id: row.complaint.id,
      description: row.complaint.description,
      status: row.complaint.status,
      type: {
        id: row.complaint.type.id,
        name: row.complaint.type.name,
      },
    },
  };
}

@Injectable()
export class ComplaintsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    createdById: string,
    dto: CreateComplaintDto,
  ): Promise<ComplaintListItem> {
    const complaintType = await this.prisma.complaintType.findFirst({
      where: { id: dto.typeId, active: true },
    });
    if (!complaintType) {
      throw new AppException(TYPE_INACTIVE_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.VALIDATION_ERROR,
      });
    }

    const data: Prisma.ComplaintUncheckedCreateInput = {
      description: dto.description,
      status: 'PENDIENTE',
      typeId: dto.typeId,
      createdById,
    };
    if (dto.locationLat !== undefined) data.locationLat = dto.locationLat;
    if (dto.locationLon !== undefined) data.locationLon = dto.locationLon;

    const created = await this.prisma.complaint.create({
      data,
      select: complaintListSelect,
    });
    return toListItem(created);
  }

  async findMine(
    userId: string,
    query: { page?: number; limit?: number },
  ): Promise<Paginated<ComplaintListItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.ComplaintWhereInput = {
      createdById: userId,
      deletedAt: null,
    };

    const [data, total] = await Promise.all([
      this.prisma.complaint.findMany({
        where,
        select: complaintListSelect,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.complaint.count({ where }),
    ]);

    return {
      data: data.map(toListItem),
      meta: paginatedMeta(page, limit, total),
    };
  }

  async findMyResponses(
    userId: string,
    query: { page?: number; limit?: number },
  ): Promise<Paginated<MyResponseItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.ComplaintResponseWhereInput = {
      complaint: { createdById: userId, deletedAt: null },
    };

    const [data, total] = await Promise.all([
      this.prisma.complaintResponse.findMany({
        where,
        select: myResponseSelect,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.complaintResponse.count({ where }),
    ]);

    return {
      data: data.map(toMyResponseItem),
      meta: paginatedMeta(page, limit, total),
    };
  }

  async findAll(
    query: ListComplaintsQueryDto,
  ): Promise<Paginated<ComplaintListItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.ComplaintWhereInput = { deletedAt: null };

    if (query.status !== undefined) where.status = query.status;
    if (query.typeId !== undefined) where.typeId = query.typeId;
    if (query.assignedToId !== undefined) {
      where.assignedToId = query.assignedToId;
    }
    if (query.q !== undefined && query.q.trim() !== '') {
      where.description = { contains: escapeLike(query.q.trim()) };
    }

    let fromDate: Date | undefined;
    let toDate: Date | undefined;
    if (query.from !== undefined) fromDate = new Date(query.from);
    if (query.to !== undefined) toDate = new Date(query.to);
    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      throw new AppException(
        INVALID_DATE_RANGE_MESSAGE,
        HttpStatus.BAD_REQUEST,
        { code: ErrorCode.VALIDATION_ERROR },
      );
    }
    if (fromDate || toDate) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (fromDate) createdAt.gte = fromDate;
      if (toDate) createdAt.lte = toDate;
      where.createdAt = createdAt;
    }

    const orderBy = this.buildOrder(query);

    const [data, total] = await Promise.all([
      this.prisma.complaint.findMany({
        where,
        select: complaintAdminListSelect,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.complaint.count({ where }),
    ]);

    return {
      data: data.map(toListItem),
      meta: paginatedMeta(page, limit, total),
    };
  }

  async findAssigned(
    userId: string,
    query: ListAssignedQueryDto,
  ): Promise<Paginated<ComplaintListItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.ComplaintWhereInput = {
      assignedToId: userId,
      deletedAt: null,
    };

    if (query.status !== undefined) where.status = query.status;
    if (query.q !== undefined && query.q.trim() !== '') {
      where.description = { contains: escapeLike(query.q.trim()) };
    }

    const orderBy = this.buildOrder(query);

    const [data, total] = await Promise.all([
      this.prisma.complaint.findMany({
        where,
        select: complaintListSelect,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.complaint.count({ where }),
    ]);

    return {
      data: data.map(toListItem),
      meta: paginatedMeta(page, limit, total),
    };
  }

  async getStats(user: AuthenticatedUser): Promise<ComplaintStats> {
    const base: Prisma.ComplaintWhereInput = { deletedAt: null };
    if (user.role === 'SE') base.assignedToId = user.id;

    const sevenDaysAgo = new Date(Date.now() - SEVEN_DAYS_MS);
    const [total, pendiente, enProceso, realizado, sinAsignar, ultimas7Dias] =
      await Promise.all([
        this.prisma.complaint.count({ where: base }),
        this.prisma.complaint.count({
          where: { ...base, status: 'PENDIENTE' },
        }),
        this.prisma.complaint.count({
          where: { ...base, status: 'EN_PROCESO' },
        }),
        this.prisma.complaint.count({
          where: { ...base, status: 'REALIZADO' },
        }),
        this.prisma.complaint.count({
          where: { ...base, assignedToId: null },
        }),
        this.prisma.complaint.count({
          where: { ...base, createdAt: { gte: sevenDaysAgo } },
        }),
      ]);

    return {
      total,
      porEstado: {
        PENDIENTE: pendiente,
        EN_PROCESO: enProceso,
        REALIZADO: realizado,
      },
      sinAsignar,
      ultimas7Dias,
    };
  }

  async findOne(id: string, user: AuthenticatedUser): Promise<ComplaintDetail> {
    const complaint = await this.prisma.complaint.findFirst({
      where: { id, deletedAt: null },
      select: complaintDetailSelect,
    });
    if (!complaint) {
      throw new AppException(
        COMPLAINT_NOT_FOUND_MESSAGE,
        HttpStatus.NOT_FOUND,
        { code: ErrorCode.NOT_FOUND },
      );
    }

    if (
      (user.role === 'CIUDADANO' && complaint.createdById !== user.id) ||
      (user.role === 'SE' && complaint.assignedToId !== user.id)
    ) {
      throw new AppException(
        COMPLAINT_NOT_FOUND_MESSAGE,
        HttpStatus.NOT_FOUND,
        { code: ErrorCode.NOT_FOUND },
      );
    }

    const detail: ComplaintDetailRow = complaint;
    return {
      ...toListItem(detail),
      responses: detail.responses.map(toResponseItem),
    };
  }

  private buildOrder(query: {
    sort?: string;
    order?: 'asc' | 'desc';
  }): Prisma.ComplaintOrderByWithRelationInput {
    const sort = query.sort === 'updatedAt' ? 'updatedAt' : 'createdAt';
    const order = query.order === 'asc' ? 'asc' : 'desc';
    return { [sort]: order };
  }
}
