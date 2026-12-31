import { HttpStatus } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';

function notificationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'n1',
    message: 'Se te asignó una nueva queja.',
    read: false,
    complaintId: 'c1',
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    ...overrides,
  };
}

async function expectAppError(
  promise: Promise<unknown>,
  status: number,
  code: ErrorCode,
  message: string,
) {
  let error: unknown;
  try {
    await promise;
  } catch (caught) {
    error = caught;
  }
  expect(error).toBeInstanceOf(AppException);
  const appError = error as AppException;
  expect(appError.getStatus()).toBe(status);
  expect(appError.code).toBe(code);
  expect(appError.message).toBe(message);
}

describe('NotificationsService', () => {
  const prisma = {
    notification: {
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  } as any;

  const realtime = {
    emitToStaff: jest.fn(),
    emitToUser: jest.fn(),
    emitToUsers: jest.fn(),
  } as any;

  let service: NotificationsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new NotificationsService(prisma, realtime);
  });

  it('create guarda message, userId y complaintId, devuelve el id y emite notification.created al usuario', async () => {
    prisma.notification.create.mockResolvedValue(notificationRow());

    const id = await service.create({
      userId: 'u1',
      complaintId: 'c1',
      message: 'Se te asignó una nueva queja.',
    });

    expect(id).toBe('n1');
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: {
        userId: 'u1',
        complaintId: 'c1',
        message: 'Se te asignó una nueva queja.',
      },
    });
    expect(realtime.emitToUser).toHaveBeenCalledWith(
      'u1',
      'notification.created',
      {
        notification: {
          id: 'n1',
          complaintId: 'c1',
          message: 'Se te asignó una nueva queja.',
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
        },
      },
    );
  });

  it('listMine filtra por userId y ordena createdAt desc paginado', async () => {
    const row = notificationRow();
    prisma.notification.findMany.mockResolvedValue([row]);
    prisma.notification.count.mockResolvedValue(1);

    const result = await service.listMine('u1', { page: 2, limit: 5 });

    expect(prisma.notification.findMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      select: {
        id: true,
        message: true,
        read: true,
        complaintId: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: 5,
      take: 5,
    });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(result).toEqual({
      data: [
        {
          id: 'n1',
          message: 'Se te asignó una nueva queja.',
          read: false,
          complaintId: 'c1',
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
        },
      ],
      meta: { page: 2, limit: 5, total: 1, totalPages: 1 },
    });
  });

  it('markRead de notificación ajena o inexistente responde 404 Notificación no encontrada', async () => {
    prisma.notification.findFirst.mockResolvedValue(null);

    await expectAppError(
      service.markRead('u1', 'n-ajena'),
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Notificación no encontrada',
    );
    expect(prisma.notification.findFirst).toHaveBeenCalledWith({
      where: { id: 'n-ajena', userId: 'u1' },
      select: {
        id: true,
        message: true,
        read: true,
        complaintId: true,
        createdAt: true,
      },
    });
    expect(prisma.notification.update).not.toHaveBeenCalled();
  });

  it('markRead marca read=true y devuelve solo id, message, read, complaintId, createdAt', async () => {
    prisma.notification.findFirst.mockResolvedValue(notificationRow());
    prisma.notification.update.mockResolvedValue(
      notificationRow({ read: true }),
    );

    const result = await service.markRead('u1', 'n1');

    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { id: 'n1' },
      data: { read: true },
      select: {
        id: true,
        message: true,
        read: true,
        complaintId: true,
        createdAt: true,
      },
    });
    expect(result).toEqual({
      id: 'n1',
      message: 'Se te asignó una nueva queja.',
      read: true,
      complaintId: 'c1',
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
    });
    expect(Object.keys(result).sort()).toEqual([
      'complaintId',
      'createdAt',
      'id',
      'message',
      'read',
    ]);
  });

  it('unreadCount cuenta solo las no leídas del usuario', async () => {
    prisma.notification.count.mockResolvedValue(4);

    const result = await service.unreadCount('u1');

    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { userId: 'u1', read: false },
    });
    expect(result).toEqual({ count: 4 });
  });

  it('markAllRead actualiza solo las no leídas del usuario', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 3 });

    const result = await service.markAllRead('u1');

    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', read: false },
      data: { read: true },
    });
    expect(result).toEqual({ updated: 3 });
  });

  it('listMine con unread=true filtra solo no leídas', async () => {
    prisma.notification.findMany.mockResolvedValue([notificationRow()]);
    prisma.notification.count.mockResolvedValue(1);

    await service.listMine('u1', { page: 1, limit: 20, unread: true });

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'u1', read: false },
      }),
    );
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { userId: 'u1', read: false },
    });
  });

  it('listMine sin unread no agrega filtro read', async () => {
    prisma.notification.findMany.mockResolvedValue([]);
    prisma.notification.count.mockResolvedValue(0);

    await service.listMine('u1', { page: 1, limit: 20 });

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1' } }),
    );
  });
});
