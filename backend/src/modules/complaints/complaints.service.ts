import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/client';
import type { ComplaintStatus } from '../../../generated/client';
import { PrismaService } from '../../config/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeService } from '../realtime/realtime.service';
import { ComplaintsResponsesService } from './complaints-responses.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { Paginated, paginatedMeta } from '../../common/dto/pagination.dto';
import { escapeLike } from '../../common/utils/like.util';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import {
  AssignComplaintDto,
  CreateComplaintDto,
  CreateMessageDto,
  CreateResponseDto,
  ListAssignedQueryDto,
  ListComplaintsQueryDto,
  RateComplaintDto,
  UpdateComplaintStatusDto,
} from './complaints.dto';
import {
  ALLOWED_SE_TRANSITIONS,
  ComplaintAnalytics,
  ComplaintDetail,
  ComplaintHistoryItem,
  ComplaintListItem,
  ComplaintMessageItem,
  ComplaintResponseItem,
  ComplaintStats,
  MyResponseItem,
} from './complaints.types';
import { NOTIFICATION_MESSAGES } from './notification-messages';

const COMPLAINT_NOT_FOUND_MESSAGE = 'Queja no encontrada';
const TYPE_INACTIVE_MESSAGE = 'El tipo de queja no existe o está inactivo';
const INVALID_DATE_RANGE_MESSAGE = 'El rango de fechas no es válido';
const INVALID_ASSIGNEE_MESSAGE =
  'El usuario asignado debe ser un agente SE activo';
const ALREADY_ASSIGNED_MESSAGE = 'La queja ya está asignada a ese agente';
const FINALIZED_REASSIGN_MESSAGE = 'No se puede reasignar una queja finalizada';
const NOT_ASSIGNED_MESSAGE = 'La queja no está asignada';
const UNASSIGN_FINALIZED_MESSAGE =
  'Solo se puede desasignar una queja pendiente o en proceso';
const SAME_STATUS_MESSAGE = 'La queja ya se encuentra en ese estado';
const INVALID_TRANSITION_MESSAGE =
  'No puedes realizar esa transición de estado';
const REOPEN_NOT_FINALIZED_MESSAGE =
  'Solo puedes reabrir una queja marcada como realizada';
const RATING_NOT_RESOLVED_MESSAGE = 'Solo puedes calificar una queja resuelta';
const ALREADY_RATED_MESSAGE = 'Ya calificaste esta queja';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const EXPORT_MAX_ROWS = 5000;
const CSV_HEADERS = [
  'id',
  'descripcion',
  'tipo',
  'estado',
  'ciudadano',
  'ci',
  'creada',
  'asignada',
  'cerrada',
  'calificacion',
  'reabierta_veces',
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function csvCell(value: unknown): string {
  let raw = '';
  if (typeof value === 'string') {
    raw = value;
  } else if (typeof value === 'number' || typeof value === 'boolean') {
    raw = String(value);
  } else if (value !== null && value !== undefined) {
    raw = JSON.stringify(value) ?? '';
  }
  const singleLine = raw.replace(/[\r\n]+/g, ' ');
  if (/[",]/.test(singleLine)) {
    return `"${singleLine.replace(/"/g, '""')}"`;
  }
  return singleLine;
}

function exportFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const h = pad(now.getHours());
  const min = pad(now.getMinutes());
  return `quejas-${y}${m}${d}-${h}${min}.csv`;
}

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
  rating: true,
  ratingComment: true,
  ratedAt: true,
  resolvedAt: true,
  reopenedCount: true,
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

const complaintMessageSelect = {
  id: true,
  body: true,
  createdAt: true,
  author: { select: { id: true, name: true, lastname: true } },
} satisfies Prisma.ComplaintMessageSelect;

const exportSelect = {
  id: true,
  description: true,
  status: true,
  type: { select: { name: true } },
  createdBy: { select: { name: true, lastname: true, ci: true } },
  assignedTo: { select: { name: true, lastname: true } },
  createdAt: true,
  resolvedAt: true,
  rating: true,
  reopenedCount: true,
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
  rating: number | null;
  ratingComment: string | null;
  ratedAt: Date | null;
  resolvedAt: Date | null;
  reopenedCount: number;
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
    rating: row.rating ?? null,
    ratingComment: row.ratingComment ?? null,
    ratedAt: row.ratedAt ?? null,
    resolvedAt: row.resolvedAt ?? null,
    reopenedCount: row.reopenedCount ?? 0,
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

function toMessageItem(row: {
  id: string;
  body: string;
  createdAt: Date;
  author: UserRef;
}): ComplaintMessageItem {
  return {
    id: row.id,
    body: row.body,
    createdAt: row.createdAt,
    author: {
      id: row.author.id,
      name: row.author.name,
      lastname: row.author.lastname,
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

interface ComplaintLoadRow {
  id: string;
  status: ComplaintStatus;
  assignedToId: string | null;
  createdById: string;
  deletedAt: Date | null;
  rating: number | null;
}

const complaintLoadSelect = {
  id: true,
  status: true,
  assignedToId: true,
  createdById: true,
  deletedAt: true,
  rating: true,
} satisfies Prisma.ComplaintSelect;

@Injectable()
export class ComplaintsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly responsesService: ComplaintsResponsesService,
    private readonly realtime: RealtimeService,
  ) {}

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
    const item = toListItem(created);
    this.realtime.emitToStaff('complaint.created', { complaint: item });
    return item;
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
    const where = this.buildComplaintWhere(query);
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

  async reopen(id: string, actor: AuthenticatedUser): Promise<ComplaintDetail> {
    const complaint = await this.loadOwnedComplaint(id, actor);
    if (complaint.status !== 'REALIZADO') {
      throw new AppException(
        REOPEN_NOT_FINALIZED_MESSAGE,
        HttpStatus.CONFLICT,
        {
          code: ErrorCode.CONFLICT,
        },
      );
    }

    await this.prisma.complaint.update({
      where: { id },
      data: {
        status: 'EN_PROCESO',
        resolvedAt: null,
        reopenedCount: { increment: 1 },
      },
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'complaint.reopen',
      entityType: 'Complaint',
      entityId: id,
      details: { from: complaint.status, to: 'EN_PROCESO' },
    });
    if (complaint.assignedToId) {
      await this.notifications.create({
        userId: complaint.assignedToId,
        complaintId: id,
        message: NOTIFICATION_MESSAGES.reopenedByCitizen,
      });
    }
    this.emitComplaintUpdated([complaint.createdById, complaint.assignedToId], {
      complaintId: id,
      status: 'EN_PROCESO',
    });

    return this.findOne(id, actor);
  }

  async rate(
    id: string,
    dto: RateComplaintDto,
    actor: AuthenticatedUser,
  ): Promise<ComplaintDetail> {
    const complaint = await this.loadOwnedComplaint(id, actor);
    if (complaint.status !== 'REALIZADO') {
      throw new AppException(RATING_NOT_RESOLVED_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.CONFLICT,
      });
    }
    if (complaint.rating !== null) {
      throw new AppException(ALREADY_RATED_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.CONFLICT,
      });
    }

    await this.prisma.complaint.update({
      where: { id },
      data: {
        rating: dto.rating,
        ratingComment: dto.comment ?? null,
        ratedAt: new Date(),
      },
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'complaint.rating',
      entityType: 'Complaint',
      entityId: id,
      details: { rating: dto.rating },
    });
    this.realtime.emitToStaff('complaint.updated', { complaintId: id });

    return this.findOne(id, actor);
  }

  async createMessage(
    id: string,
    dto: CreateMessageDto,
    actor: AuthenticatedUser,
  ): Promise<ComplaintMessageItem> {
    const complaint = await this.loadOwnedComplaint(id, actor);
    const created = await this.prisma.complaintMessage.create({
      data: {
        complaintId: id,
        authorId: actor.id,
        body: dto.body,
      },
      select: complaintMessageSelect,
    });
    const message = toMessageItem(created);

    await this.audit.log({
      actorId: actor.id,
      action: 'complaint.message',
      entityType: 'Complaint',
      entityId: id,
      details: { messageId: message.id },
    });
    if (complaint.assignedToId) {
      await this.notifications.create({
        userId: complaint.assignedToId,
        complaintId: id,
        message: NOTIFICATION_MESSAGES.newCitizenMessage,
      });
    }
    const payload = { complaintId: id, message };
    this.realtime.emitToStaff('complaint.message.created', payload);
    this.realtime.emitToUsers(
      [complaint.createdById, complaint.assignedToId],
      'complaint.message.created',
      payload,
    );

    return message;
  }

  async listMessages(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ComplaintMessageItem[]> {
    await this.loadComplaintForViewer(id, actor);
    const rows = await this.prisma.complaintMessage.findMany({
      where: { complaintId: id },
      select: complaintMessageSelect,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toMessageItem);
  }

  async history(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ComplaintHistoryItem[]> {
    await this.loadComplaintForViewer(id, actor);
    const logs = await this.prisma.auditLog.findMany({
      where: { entityType: 'Complaint', entityId: id },
      select: {
        id: true,
        action: true,
        actorId: true,
        details: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    const actorIds = Array.from(
      new Set(
        logs
          .map((entry: { actorId: string | null }) => entry.actorId)
          .filter((actorId: string | null): actorId is string => !!actorId),
      ),
    );
    const users =
      actorIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: { id: true, name: true, lastname: true },
          })
        : [];
    const usersById = new Map<
      string,
      { id: string; name: string; lastname: string }
    >(
      users.map((user: { id: string; name: string; lastname: string }) => [
        user.id,
        { id: user.id, name: user.name, lastname: user.lastname },
      ]),
    );
    return logs.map(
      (entry: {
        id: string;
        action: string;
        actorId: string | null;
        details: unknown;
        createdAt: Date;
      }): ComplaintHistoryItem => ({
        id: entry.id,
        action: entry.action,
        actor: entry.actorId ? (usersById.get(entry.actorId) ?? null) : null,
        details:
          entry.details !== null &&
          typeof entry.details === 'object' &&
          !Array.isArray(entry.details)
            ? (entry.details as Record<string, unknown>)
            : null,
        createdAt: entry.createdAt,
      }),
    );
  }

  async exportCsv(
    query: ListComplaintsQueryDto,
  ): Promise<{ filename: string; content: string }> {
    const where = this.buildComplaintWhere(query);
    const rows = await this.prisma.complaint.findMany({
      where,
      select: exportSelect,
      orderBy: this.buildOrder(query),
      take: EXPORT_MAX_ROWS,
    });
    const lines = [CSV_HEADERS.join(',')];
    for (const row of rows) {
      lines.push(
        [
          row.id,
          row.description,
          row.type.name,
          row.status,
          `${row.createdBy.name} ${row.createdBy.lastname}`,
          row.createdBy.ci,
          row.createdAt instanceof Date
            ? row.createdAt.toISOString()
            : row.createdAt,
          row.assignedTo
            ? `${row.assignedTo.name} ${row.assignedTo.lastname}`
            : '',
          row.resolvedAt instanceof Date
            ? row.resolvedAt.toISOString()
            : (row.resolvedAt ?? ''),
          row.rating ?? '',
          row.reopenedCount,
        ]
          .map(csvCell)
          .join(','),
      );
    }
    const now = new Date();
    return {
      filename: exportFileName(now),
      content: '\uFEFF' + lines.join('\n') + '\n',
    };
  }

  async analytics(): Promise<ComplaintAnalytics> {
    const now = new Date();
    const todayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const seriesStart = new Date(todayStart.getTime() - 13 * DAY_MS);

    const [
      total,
      pendiente,
      enProceso,
      realizado,
      reabiertas,
      resolvedRows,
      ratingRows,
      typeGroups,
      agentGroups,
      resolvedAgentGroups,
      recentComplaints,
    ] = await Promise.all([
      this.prisma.complaint.count({ where: { deletedAt: null } }),
      this.prisma.complaint.count({
        where: { deletedAt: null, status: 'PENDIENTE' },
      }),
      this.prisma.complaint.count({
        where: { deletedAt: null, status: 'EN_PROCESO' },
      }),
      this.prisma.complaint.count({
        where: { deletedAt: null, status: 'REALIZADO' },
      }),
      this.prisma.complaint.count({
        where: { deletedAt: null, reopenedCount: { gt: 0 } },
      }),
      this.prisma.complaint.findMany({
        where: {
          deletedAt: null,
          status: 'REALIZADO',
          resolvedAt: { not: null },
        },
        select: { createdAt: true, resolvedAt: true },
      }),
      this.prisma.complaint.findMany({
        where: { deletedAt: null, rating: { not: null } },
        select: { rating: true },
      }),
      this.prisma.complaint.groupBy({
        by: ['typeId'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.complaint.groupBy({
        by: ['assignedToId'],
        where: { deletedAt: null, assignedToId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.complaint.groupBy({
        by: ['assignedToId'],
        where: {
          deletedAt: null,
          assignedToId: { not: null },
          status: 'REALIZADO',
        },
        _count: { _all: true },
      }),
      this.prisma.complaint.findMany({
        where: { deletedAt: null, createdAt: { gte: seriesStart } },
        select: { createdAt: true },
      }),
    ]);

    const resolutionHours = resolvedRows
      .filter(
        (row: { createdAt: Date; resolvedAt: Date | null }) =>
          row.resolvedAt !== null,
      )
      .map(
        (row: { createdAt: Date; resolvedAt: Date | null }) =>
          (row.resolvedAt!.getTime() - row.createdAt.getTime()) / 3600000,
      );
    const promedioResolucionHoras =
      resolutionHours.length > 0
        ? round2(
            resolutionHours.reduce(
              (sum: number, value: number) => sum + value,
              0,
            ) / resolutionHours.length,
          )
        : null;

    const ratings = ratingRows
      .map((row: { rating: number | null }) => row.rating)
      .filter((rating: number | null): rating is number => rating !== null);
    const promedioCalificacion =
      ratings.length > 0
        ? round2(
            ratings.reduce((sum: number, value: number) => sum + value, 0) /
              ratings.length,
          )
        : null;

    const typeIds = typeGroups.map((group: { typeId: string }) => group.typeId);
    const types =
      typeIds.length > 0
        ? await this.prisma.complaintType.findMany({
            where: { id: { in: typeIds } },
            select: { id: true, name: true },
          })
        : [];
    const typeNames = new Map<string, string>(
      types.map((type: { id: string; name: string }) => [type.id, type.name]),
    );
    const porTipo = typeGroups
      .map((group: { typeId: string; _count: { _all: number } }) => ({
        id: group.typeId,
        name: typeNames.get(group.typeId) ?? '',
        count: group._count._all,
      }))
      .sort(
        (
          a: { count: number; name: string },
          b: { count: number; name: string },
        ) => b.count - a.count || a.name.localeCompare(b.name),
      );

    const assignedCounts = new Map<string, number>();
    for (const group of agentGroups as Array<{
      assignedToId: string | null;
      _count: { _all: number };
    }>) {
      if (group.assignedToId) {
        assignedCounts.set(group.assignedToId, group._count._all);
      }
    }
    const resolvedCounts = new Map<string, number>();
    for (const group of resolvedAgentGroups as Array<{
      assignedToId: string | null;
      _count: { _all: number };
    }>) {
      if (group.assignedToId) {
        resolvedCounts.set(group.assignedToId, group._count._all);
      }
    }
    const agentIds = Array.from(assignedCounts.entries())
      .filter(([, count]) => count > 0)
      .map(([id]) => id);
    const agents =
      agentIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: agentIds }, role: 'SE', deletedAt: null },
            select: { id: true, name: true, lastname: true },
          })
        : [];
    const porAgente = agents
      .map((agent: { id: string; name: string; lastname: string }) => ({
        id: agent.id,
        name: agent.name,
        lastname: agent.lastname,
        asignadas: assignedCounts.get(agent.id) ?? 0,
        resueltas: resolvedCounts.get(agent.id) ?? 0,
      }))
      .filter((agent: { asignadas: number }) => agent.asignadas > 0)
      .sort(
        (
          a: { asignadas: number; name: string },
          b: { asignadas: number; name: string },
        ) => b.asignadas - a.asignadas || a.name.localeCompare(b.name),
      );

    const dayCounts = new Map<string, number>();
    const series: Array<{ date: string; count: number }> = [];
    for (let i = 13; i >= 0; i -= 1) {
      const day = new Date(todayStart.getTime() - i * DAY_MS);
      const key = dateKey(day);
      dayCounts.set(key, 0);
      series.push({ date: key, count: 0 });
    }
    for (const row of recentComplaints as Array<{ createdAt: Date }>) {
      const key = dateKey(row.createdAt);
      if (dayCounts.has(key)) {
        dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
      }
    }
    for (const entry of series) {
      entry.count = dayCounts.get(entry.date) ?? 0;
    }

    return {
      total,
      porEstado: {
        PENDIENTE: pendiente,
        EN_PROCESO: enProceso,
        REALIZADO: realizado,
      },
      porTipo,
      promedioResolucionHoras,
      promedioCalificacion,
      totalCalificadas: ratings.length,
      reabiertas,
      porAgente,
      serieUltimos14Dias: series,
    };
  }

  async assign(
    id: string,
    dto: AssignComplaintDto,
    actor: AuthenticatedUser,
  ): Promise<ComplaintDetail> {
    const complaint = await this.loadComplaint(id);

    const target = await this.prisma.user.findUnique({
      where: { id: dto.assignedToId },
    });
    if (
      !target ||
      target.role !== 'SE' ||
      !target.isActive ||
      target.deletedAt !== null
    ) {
      throw new AppException(INVALID_ASSIGNEE_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.VALIDATION_ERROR,
      });
    }

    if (complaint.status === 'REALIZADO') {
      throw new AppException(FINALIZED_REASSIGN_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.CONFLICT,
      });
    }
    if (complaint.assignedToId === dto.assignedToId) {
      throw new AppException(ALREADY_ASSIGNED_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.CONFLICT,
      });
    }

    await this.prisma.complaint.update({
      where: { id },
      data: { assignedToId: dto.assignedToId },
    });
    await this.notifications.create({
      userId: dto.assignedToId,
      complaintId: id,
      message: NOTIFICATION_MESSAGES.assignedToSe,
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'complaint.assign',
      entityType: 'Complaint',
      entityId: id,
      details: { assignedToId: dto.assignedToId },
    });
    this.emitComplaintUpdated(
      [complaint.createdById, complaint.assignedToId, dto.assignedToId],
      { complaintId: id, assignedToId: dto.assignedToId },
    );

    return this.findOne(id, actor);
  }

  async unassign(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ComplaintDetail> {
    const complaint = await this.loadComplaint(id);
    if (!complaint.assignedToId) {
      throw new AppException(NOT_ASSIGNED_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.CONFLICT,
      });
    }
    if (complaint.status === 'REALIZADO') {
      throw new AppException(UNASSIGN_FINALIZED_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.CONFLICT,
      });
    }

    const previousAssigneeId = complaint.assignedToId;
    await this.prisma.complaint.update({
      where: { id },
      data: { assignedToId: null },
    });
    await this.notifications.create({
      userId: previousAssigneeId,
      complaintId: id,
      message: NOTIFICATION_MESSAGES.unassignedFromSe,
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'complaint.unassign',
      entityType: 'Complaint',
      entityId: id,
    });
    this.emitComplaintUpdated([complaint.createdById, previousAssigneeId], {
      complaintId: id,
      assignedToId: null,
    });

    return this.findOne(id, actor);
  }

  async changeStatus(
    id: string,
    dto: UpdateComplaintStatusDto,
    actor: AuthenticatedUser,
  ): Promise<ComplaintDetail> {
    const complaint = await this.loadComplaintForActor(id, actor);
    if (dto.status === complaint.status) {
      throw new AppException(SAME_STATUS_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.CONFLICT,
      });
    }
    if (
      actor.role === 'SE' &&
      !ALLOWED_SE_TRANSITIONS[complaint.status].includes(dto.status)
    ) {
      throw new AppException(INVALID_TRANSITION_MESSAGE, HttpStatus.FORBIDDEN, {
        code: ErrorCode.FORBIDDEN,
      });
    }

    const updateData: Prisma.ComplaintUpdateInput = { status: dto.status };
    if (dto.status === 'REALIZADO') {
      updateData.resolvedAt = new Date();
    } else if (complaint.status === 'REALIZADO') {
      updateData.resolvedAt = null;
    }
    await this.prisma.complaint.update({
      where: { id },
      data: updateData,
    });
    await this.notifications.create({
      userId: complaint.createdById,
      complaintId: id,
      message: NOTIFICATION_MESSAGES.statusChanged(dto.status),
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'complaint.status',
      entityType: 'Complaint',
      entityId: id,
      details: { from: complaint.status, to: dto.status },
    });
    this.emitComplaintUpdated([complaint.createdById, complaint.assignedToId], {
      complaintId: id,
      status: dto.status,
    });

    return this.findOne(id, actor);
  }

  async addResponse(
    id: string,
    dto: CreateResponseDto,
    actor: AuthenticatedUser,
  ): Promise<ComplaintDetail> {
    const complaint = await this.loadComplaintForActor(id, actor);
    const response = await this.responsesService.create(id, dto, actor);

    if (complaint.status === 'PENDIENTE') {
      await this.prisma.complaint.update({
        where: { id },
        data: { status: 'EN_PROCESO' },
      });
    }
    await this.notifications.create({
      userId: complaint.createdById,
      complaintId: id,
      message: NOTIFICATION_MESSAGES.responseAdded,
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'complaint.response',
      entityType: 'Complaint',
      entityId: id,
      details: { responseId: response.id },
    });
    const responsePayload = { complaintId: id, response };
    this.realtime.emitToStaff('complaint.response.created', responsePayload);
    this.realtime.emitToUsers(
      [complaint.createdById, complaint.assignedToId],
      'complaint.response.created',
      responsePayload,
    );

    return this.findOne(id, actor);
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    const complaint = await this.loadComplaint(id);
    await this.prisma.complaint.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'complaint.delete',
      entityType: 'Complaint',
      entityId: id,
    });
    this.emitComplaintUpdated([complaint.createdById, complaint.assignedToId], {
      complaintId: id,
      deleted: true,
    });
  }

  private emitComplaintUpdated(
    affectedUserIds: Array<string | null | undefined>,
    changes: {
      complaintId: string;
      status?: ComplaintStatus;
      assignedToId?: string | null;
      deleted?: boolean;
    },
  ): void {
    this.realtime.emitToStaff('complaint.updated', changes);
    this.realtime.emitToUsers(affectedUserIds, 'complaint.updated', changes);
  }

  private async loadComplaint(id: string): Promise<ComplaintLoadRow> {
    const complaint = await this.prisma.complaint.findFirst({
      where: { id, deletedAt: null },
      select: complaintLoadSelect,
    });
    if (!complaint || complaint.deletedAt) {
      throw new AppException(
        COMPLAINT_NOT_FOUND_MESSAGE,
        HttpStatus.NOT_FOUND,
        { code: ErrorCode.NOT_FOUND },
      );
    }
    return complaint;
  }

  private async loadComplaintForActor(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ComplaintLoadRow> {
    const complaint = await this.loadComplaint(id);
    if (actor.role === 'SE' && complaint.assignedToId !== actor.id) {
      throw new AppException(
        COMPLAINT_NOT_FOUND_MESSAGE,
        HttpStatus.NOT_FOUND,
        { code: ErrorCode.NOT_FOUND },
      );
    }
    return complaint;
  }

  private buildComplaintWhere(
    query: ListComplaintsQueryDto,
  ): Prisma.ComplaintWhereInput {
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

    return where;
  }

  private async loadOwnedComplaint(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ComplaintLoadRow> {
    const complaint = await this.loadComplaint(id);
    if (actor.role !== 'CIUDADANO' || complaint.createdById !== actor.id) {
      throw new AppException(
        COMPLAINT_NOT_FOUND_MESSAGE,
        HttpStatus.NOT_FOUND,
        { code: ErrorCode.NOT_FOUND },
      );
    }
    return complaint;
  }

  private async loadComplaintForViewer(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ComplaintLoadRow> {
    const complaint = await this.loadComplaint(id);
    if (
      (actor.role === 'CIUDADANO' && complaint.createdById !== actor.id) ||
      (actor.role === 'SE' && complaint.assignedToId !== actor.id)
    ) {
      throw new AppException(
        COMPLAINT_NOT_FOUND_MESSAGE,
        HttpStatus.NOT_FOUND,
        { code: ErrorCode.NOT_FOUND },
      );
    }
    return complaint;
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
