import { Logger } from '@nestjs/common';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  const prisma = {
    auditLog: {
      create: jest.fn(),
    },
  } as any;

  let service: AuditService;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    service = new AuditService(prisma);
  });

  it('crea el registro con actorId, action, entityType, entityId y details', async () => {
    prisma.auditLog.create.mockResolvedValue({ id: 'a1' });

    await service.log({
      actorId: 'u1',
      action: 'user.delete',
      entityType: 'User',
      entityId: 'u2',
      details: { motivo: 'baja' },
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: 'u1',
        action: 'user.delete',
        entityType: 'User',
        entityId: 'u2',
        details: { motivo: 'baja' },
      },
    });
  });

  it('no lanza si prisma.auditLog.create falla', async () => {
    prisma.auditLog.create.mockRejectedValue(new Error('db caida'));

    await expect(
      service.log({
        action: 'user.delete',
        entityType: 'User',
      }),
    ).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
  });
});
