import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../../../generated/client';
import { PrismaService } from '../../config/prisma.service';
import { Paginated, paginatedMeta } from '../../common/dto/pagination.dto';
import { escapeLike } from '../../common/utils/like.util';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { ListAuditQueryDto } from './audit.dto';

export interface AuditLogParams {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}

export interface AuditListItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actor: { id: string; name: string; lastname: string } | null;
  details: Record<string, unknown> | null;
  createdAt: Date;
}

const INVALID_DATE_RANGE_MESSAGE = 'El rango de fechas no es válido';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(params: AuditLogParams): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: params.actorId ?? null,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId ?? null,
          details: params.details as Prisma.InputJsonValue | undefined,
        },
      });
    } catch (error) {
      this.logger.error(
        `No se pudo registrar la auditoría ${params.action}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async list(query: ListAuditQueryDto): Promise<Paginated<AuditListItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.AuditLogWhereInput = {};

    if (query.actorId !== undefined) where.actorId = query.actorId;
    if (query.entityType !== undefined) where.entityType = query.entityType;
    if (query.action !== undefined && query.action !== '') {
      if (query.action.endsWith('*')) {
        const prefix = query.action.slice(0, -1);
        if (prefix !== '') {
          where.action = { startsWith: escapeLike(prefix) };
        }
      } else {
        where.action = query.action;
      }
    }

    const fromDate =
      query.from !== undefined ? new Date(query.from) : undefined;
    const toDate = query.to !== undefined ? new Date(query.to) : undefined;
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

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          actorId: true,
          details: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    const actorIds = Array.from(
      new Set(
        rows
          .map((row: { actorId: string | null }) => row.actorId)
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

    return {
      data: rows.map(
        (row: {
          id: string;
          action: string;
          entityType: string;
          entityId: string | null;
          actorId: string | null;
          details: unknown;
          createdAt: Date;
        }): AuditListItem => ({
          id: row.id,
          action: row.action,
          entityType: row.entityType,
          entityId: row.entityId,
          actor: row.actorId ? (usersById.get(row.actorId) ?? null) : null,
          details:
            row.details !== null &&
            typeof row.details === 'object' &&
            !Array.isArray(row.details)
              ? (row.details as Record<string, unknown>)
              : null,
          createdAt: row.createdAt,
        }),
      ),
      meta: paginatedMeta(page, limit, total),
    };
  }
}
