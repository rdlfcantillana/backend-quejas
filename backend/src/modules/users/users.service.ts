import { HttpStatus, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import type { Prisma } from '../../../generated/client';
import { PrismaService } from '../../config/prisma.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { Paginated, paginatedMeta } from '../../common/dto/pagination.dto';
import { escapeLike } from '../../common/utils/like.util';
import { csvDocument, dateStamp } from '../../common/utils/csv.util';
import { AuditService } from '../audit/audit.service';
import { CreateUserDto, ListUsersQueryDto, UpdateUserDto } from './users.dto';
import { USER_PUBLIC_SELECT, UserPublic } from './user.select';

export type { UserPublic };

export interface SEWorkloadItem {
  id: string;
  name: string;
  lastname: string;
  email: string;
  counts: {
    PENDIENTE: number;
    EN_PROCESO: number;
    REALIZADO: number;
  };
  total: number;
}

const USER_NOT_FOUND_MESSAGE = 'Usuario no encontrado';
const ACCOUNT_DISABLED_MESSAGE =
  'Esta cuenta está desactivada; contacta al administrador';
const OPEN_COMPLAINTS_MESSAGE =
  'Este agente tiene quejas abiertas asignadas. Reasígnalas antes de continuar.';
const EXPORT_MAX_ROWS = 5000;
const USER_EXPORT_HEADERS = [
  'id',
  'nombre',
  'apellido',
  'ci',
  'email',
  'rol',
  'activo',
  'eliminado',
  'ultimo_acceso',
  'creado',
];

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private buildUserWhere(query: ListUsersQueryDto): Prisma.UserWhereInput {
    const where: Prisma.UserWhereInput = {};

    if (query.q !== undefined && query.q.trim() !== '') {
      const q = escapeLike(query.q.trim());
      where.OR = [
        { name: { contains: q } },
        { lastname: { contains: q } },
        { email: { contains: q } },
        { ci: { contains: q } },
      ];
    }
    if (query.role !== undefined) where.role = query.role;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    where.deletedAt = query.deleted === true ? { not: null } : null;
    return where;
  }

  async findAll(query: ListUsersQueryDto): Promise<Paginated<UserPublic>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = this.buildUserWhere(query);

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: USER_PUBLIC_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { data, meta: paginatedMeta(page, limit, total) };
  }

  async findOne(id: string): Promise<UserPublic> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });
    if (!user || user.deletedAt != null) {
      throw new AppException(USER_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }
    return user;
  }

  async create(dto: CreateUserDto, actorId: string): Promise<UserPublic> {
    const email = dto.email.trim().toLowerCase();
    const ci = dto.ci.trim();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { ci }] },
    });
    if (existing) {
      if (existing.deletedAt != null) {
        throw new AppException(ACCOUNT_DISABLED_MESSAGE, HttpStatus.CONFLICT, {
          code: ErrorCode.CONFLICT,
        });
      }
      throw new AppException(
        existing.email === email
          ? 'Ya existe un usuario con ese email'
          : 'Ya existe un usuario con esa cédula',
        HttpStatus.CONFLICT,
        { code: ErrorCode.CONFLICT },
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        lastname: dto.lastname,
        ci,
        email,
        passwordHash,
        role: dto.role,
        mustChangePassword: true,
        isActive: true,
      },
      select: USER_PUBLIC_SELECT,
    });

    await this.audit.log({
      actorId,
      action: 'user.create',
      entityType: 'User',
      entityId: user.id,
      details: { role: user.role },
    });

    return user;
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    actorId: string,
  ): Promise<UserPublic> {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });
    if (!target || target.deletedAt != null) {
      throw new AppException(USER_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }

    if (id === actorId) {
      if (dto.role !== undefined && dto.role !== target.role) {
        throw new AppException(
          'No puedes cambiar tu propio rol',
          HttpStatus.FORBIDDEN,
          { code: ErrorCode.FORBIDDEN },
        );
      }
      if (dto.isActive === false) {
        throw new AppException(
          'No puedes desactivar tu propia cuenta',
          HttpStatus.FORBIDDEN,
          { code: ErrorCode.FORBIDDEN },
        );
      }
    }

    if (
      target.role === 'SE' &&
      ((dto.role !== undefined && dto.role !== 'SE') || dto.isActive === false)
    ) {
      await this.assertNoOpenComplaints(id);
    }

    const data: Prisma.UserUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.lastname !== undefined) data.lastname = dto.lastname;
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    if (dto.email !== undefined) {
      const email = dto.email.trim().toLowerCase();
      if (email !== target.email) {
        const existing = await this.prisma.user.findUnique({
          where: { email },
          select: USER_PUBLIC_SELECT,
        });
        if (existing && existing.id !== id) {
          throw new AppException(
            'Ya existe un usuario con ese email',
            HttpStatus.CONFLICT,
            { code: ErrorCode.CONFLICT },
          );
        }
      }
      data.email = email;
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data,
      select: USER_PUBLIC_SELECT,
    });

    await this.audit.log({
      actorId,
      action: 'user.update',
      entityType: 'User',
      entityId: id,
      details: { fields: Object.keys(data) },
    });

    return updated;
  }

  async remove(id: string, actorId: string): Promise<void> {
    if (id === actorId) {
      throw new AppException(
        'No puedes eliminar tu propia cuenta',
        HttpStatus.FORBIDDEN,
        { code: ErrorCode.FORBIDDEN },
      );
    }

    const target = await this.prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });
    if (!target || target.deletedAt != null) {
      throw new AppException(USER_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }

    if (target.role === 'SE') {
      await this.assertNoOpenComplaints(id);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
      await tx.refreshToken.deleteMany({ where: { userId: id } });
    });

    await this.audit.log({
      actorId,
      action: 'user.delete',
      entityType: 'User',
      entityId: id,
    });
  }

  async restore(id: string, actorId: string): Promise<UserPublic> {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });
    if (!target) {
      throw new AppException(USER_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }

    const restored = await this.prisma.user.update({
      where: { id },
      data: {
        deletedAt: null,
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
      select: USER_PUBLIC_SELECT,
    });

    await this.audit.log({
      actorId,
      action: 'user.restore',
      entityType: 'User',
      entityId: id,
    });

    return restored;
  }

  async exportCsv(
    query: ListUsersQueryDto,
  ): Promise<{ filename: string; content: string }> {
    const where = this.buildUserWhere(query);
    const rows = await this.prisma.user.findMany({
      where,
      select: USER_PUBLIC_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: EXPORT_MAX_ROWS,
    });
    const rowsOut: unknown[][] = [USER_EXPORT_HEADERS];
    for (const user of rows as UserPublic[]) {
      rowsOut.push([
        user.id,
        user.name,
        user.lastname,
        user.ci,
        user.email,
        user.role,
        user.isActive ? 'sí' : 'no',
        user.deletedAt ? 'sí' : 'no',
        user.lastLoginAt instanceof Date
          ? user.lastLoginAt.toISOString()
          : (user.lastLoginAt ?? ''),
        user.createdAt instanceof Date
          ? user.createdAt.toISOString()
          : user.createdAt,
      ]);
    }
    return {
      filename: `usuarios-${dateStamp(new Date())}.csv`,
      content: csvDocument(rowsOut),
    };
  }

  async revokeSessions(id: string, actorId: string): Promise<void> {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, deletedAt: true },
    });
    if (!target || target.deletedAt != null) {
      throw new AppException(USER_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }
    await this.prisma.refreshToken.deleteMany({ where: { userId: id } });
    await this.audit.log({
      actorId,
      action: 'user.revoke_sessions',
      entityType: 'User',
      entityId: id,
    });
  }

  async forcePasswordChange(id: string, actorId: string): Promise<void> {
    if (id === actorId) {
      throw new AppException(
        'No puedes forzar el cambio de contraseña de tu propia cuenta',
        HttpStatus.BAD_REQUEST,
        { code: ErrorCode.VALIDATION_ERROR },
      );
    }
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, deletedAt: true },
    });
    if (!target || target.deletedAt != null) {
      throw new AppException(USER_NOT_FOUND_MESSAGE, HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { mustChangePassword: true },
      });
      await tx.refreshToken.deleteMany({ where: { userId: id } });
    });
    await this.audit.log({
      actorId,
      action: 'user.force_password_change',
      entityType: 'User',
      entityId: id,
    });
  }

  async getSeWorkload(): Promise<SEWorkloadItem[]> {
    const agents = await this.prisma.user.findMany({
      where: { role: 'SE', isActive: true, deletedAt: null },
      select: { id: true, name: true, lastname: true, email: true },
      orderBy: { name: 'asc' },
    });

    if (agents.length === 0) return [];

    const ids = agents.map((agent) => agent.id);
    const grouped = await this.prisma.complaint.groupBy({
      by: ['assignedToId', 'status'],
      where: { assignedToId: { in: ids }, deletedAt: null },
      _count: { _all: true },
    });

    const countsByAgent = new Map<
      string,
      { PENDIENTE: number; EN_PROCESO: number; REALIZADO: number }
    >();
    for (const agent of agents) {
      countsByAgent.set(agent.id, {
        PENDIENTE: 0,
        EN_PROCESO: 0,
        REALIZADO: 0,
      });
    }

    for (const row of grouped) {
      const counts = row.assignedToId
        ? countsByAgent.get(row.assignedToId)
        : undefined;
      if (!counts) continue;
      const rawCount = (
        row as unknown as { _count: number | { _all?: number } }
      )._count;
      const count =
        typeof rawCount === 'number' ? rawCount : (rawCount?._all ?? 0);
      if (row.status === 'PENDIENTE') counts.PENDIENTE += count;
      else if (row.status === 'EN_PROCESO') counts.EN_PROCESO += count;
      else if (row.status === 'REALIZADO') counts.REALIZADO += count;
    }

    const result: SEWorkloadItem[] = agents.map((agent) => {
      const counts = countsByAgent.get(agent.id)!;
      return {
        id: agent.id,
        name: agent.name,
        lastname: agent.lastname,
        email: agent.email,
        counts,
        total: counts.PENDIENTE + counts.EN_PROCESO + counts.REALIZADO,
      };
    });

    result.sort((a, b) => a.name.localeCompare(b.name));
    return result;
  }

  private async assertNoOpenComplaints(userId: string): Promise<void> {
    const count = await this.prisma.complaint.count({
      where: {
        assignedToId: userId,
        status: { notIn: ['REALIZADO', 'ANULADA'] },
        deletedAt: null,
      },
    });
    if (count > 0) {
      throw new AppException(OPEN_COMPLAINTS_MESSAGE, HttpStatus.CONFLICT, {
        code: ErrorCode.USER_HAS_OPEN_COMPLAINTS,
        details: { count },
      });
    }
  }
}
