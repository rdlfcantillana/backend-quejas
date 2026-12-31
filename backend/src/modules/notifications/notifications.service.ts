import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/client';
import { PrismaService } from '../../config/prisma.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { Paginated, paginatedMeta } from '../../common/dto/pagination.dto';
import { RealtimeService } from '../realtime/realtime.service';

export interface NotificationItem {
  id: string;
  message: string;
  read: boolean;
  complaintId: string | null;
  createdAt: Date;
}

export interface ListNotificationsQuery {
  page?: number;
  limit?: number;
  unread?: boolean;
}

export interface CreateNotificationInput {
  userId: string;
  complaintId?: string | null;
  message: string;
}

const NOTIFICATION_SELECT = {
  id: true,
  message: true,
  read: true,
  complaintId: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

const NOTIFICATION_NOT_FOUND_MESSAGE = 'Notificación no encontrada';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async create(input: CreateNotificationInput): Promise<string> {
    const created = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        complaintId: input.complaintId ?? null,
        message: input.message,
      },
    });
    this.realtime.emitToUser(input.userId, 'notification.created', {
      notification: {
        id: created.id,
        complaintId: created.complaintId,
        message: created.message,
        createdAt: created.createdAt,
      },
    });
    return created.id;
  }

  async listMine(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<Paginated<NotificationItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.NotificationWhereInput = { userId };
    if (query.unread === true) where.read = false;

    const [data, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        select: NOTIFICATION_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      data: data.map((item) => ({
        id: item.id,
        message: item.message,
        read: item.read,
        complaintId: item.complaintId,
        createdAt: item.createdAt,
      })),
      meta: paginatedMeta(page, limit, total),
    };
  }

  async unreadCount(userId: string): Promise<{ count: number }> {
    const count = await this.prisma.notification.count({
      where: { userId, read: false },
    });
    return { count };
  }

  async markRead(userId: string, id: string): Promise<NotificationItem> {
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: NOTIFICATION_SELECT,
    });
    if (!notification) {
      throw new AppException(
        NOTIFICATION_NOT_FOUND_MESSAGE,
        HttpStatus.NOT_FOUND,
        {
          code: ErrorCode.NOT_FOUND,
        },
      );
    }

    const updated = await this.prisma.notification.update({
      where: { id },
      data: { read: true },
      select: NOTIFICATION_SELECT,
    });

    return {
      id: updated.id,
      message: updated.message,
      read: updated.read,
      complaintId: updated.complaintId,
      createdAt: updated.createdAt,
    };
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
    return { updated: result.count };
  }
}
