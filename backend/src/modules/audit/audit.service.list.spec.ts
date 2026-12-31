import { HttpStatus } from '@nestjs/common';
import { AuditService } from './audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';

function auditRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    action: 'complaint.edit',
    entityType: 'Complaint',
    entityId: 'c1',
    actorId: 'u1',
    details: { fields: ['priority'] },
    createdAt: new Date('2026-12-31T10:00:00.000Z'),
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

describe('AuditService.list', () => {
  const prisma = {
    auditLog: {
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
    },
  } as any;
  let service: AuditService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuditService(prisma);
  });

  it('lista paginado createdAt desc con actor resuelto y details objeto', async () => {
    prisma.auditLog.findMany.mockResolvedValue([
      auditRow(),
      auditRow({
        id: 'a2',
        actorId: null,
        details: ['no-objeto'],
        entityId: null,
      }),
    ]);
    prisma.auditLog.count.mockResolvedValue(2);
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', name: 'Ana', lastname: 'Admin' },
    ]);

    const result = await service.list({ page: 2, limit: 10 });

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
      where: {},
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
      skip: 10,
      take: 10,
    });
    expect(prisma.auditLog.count).toHaveBeenCalledWith({ where: {} });
    expect(result).toEqual({
      data: [
        {
          id: 'a1',
          action: 'complaint.edit',
          entityType: 'Complaint',
          entityId: 'c1',
          actor: { id: 'u1', name: 'Ana', lastname: 'Admin' },
          details: { fields: ['priority'] },
          createdAt: new Date('2026-12-31T10:00:00.000Z'),
        },
        {
          id: 'a2',
          action: 'complaint.edit',
          entityType: 'Complaint',
          entityId: null,
          actor: null,
          details: null,
          createdAt: new Date('2026-12-31T10:00:00.000Z'),
        },
      ],
      meta: { page: 2, limit: 10, total: 2, totalPages: 1 },
    });
  });

  it('filtra actorId, entityType, action exacta o prefijo con * y rango de fechas', async () => {
    prisma.auditLog.findMany.mockResolvedValue([]);
    prisma.auditLog.count.mockResolvedValue(0);

    await service.list({
      actorId: 'u1',
      entityType: 'Complaint',
      action: 'complaint.',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-31T23:59:59.999Z',
    });
    expect(prisma.auditLog.findMany.mock.calls[0][0].where).toEqual({
      actorId: 'u1',
      entityType: 'Complaint',
      action: 'complaint.',
      createdAt: {
        gte: new Date('2026-12-01T00:00:00.000Z'),
        lte: new Date('2026-12-31T23:59:59.999Z'),
      },
    });

    await service.list({ action: 'complaint.*' });
    expect(prisma.auditLog.findMany.mock.calls[1][0].where).toEqual({
      action: { startsWith: 'complaint.' },
    });

    await service.list({ action: 'settings.update' });
    expect(prisma.auditLog.findMany.mock.calls[2][0].where).toEqual({
      action: 'settings.update',
    });
  });

  it('rechaza from mayor que to con 400 El rango de fechas no es válido', async () => {
    await expectAppError(
      service.list({
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-01-01T00:00:00.000Z',
      }),
      HttpStatus.BAD_REQUEST,
      ErrorCode.VALIDATION_ERROR,
      'El rango de fechas no es válido',
    );
    expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
  });
});
