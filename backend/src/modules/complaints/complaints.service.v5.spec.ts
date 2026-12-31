import { HttpStatus } from '@nestjs/common';
import { ComplaintsService } from './complaints.service';
import { ComplaintsResponsesService } from './complaints-responses.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { CANCEL_REASON_LABELS, computeDueAt } from './complaints.constants';

function actor(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'adm1',
    email: 'adm1@quejas.local',
    name: 'Admin',
    lastname: 'Uno',
    role: 'ADMIN',
    mustChangePassword: false,
    ...overrides,
  };
}

function listRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    description: 'Descripcion valida de queja',
    status: 'ANULADA',
    type: { id: 't1', name: 'Agua' },
    createdBy: { id: 'cit1', name: 'Ciu', lastname: 'Dano' },
    assignedTo: { id: 'se1', name: 'Ana', lastname: 'Agente' },
    locationLat: null,
    locationLon: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T11:00:00.000Z'),
    priority: 'MEDIA',
    dueAt: new Date('2026-12-04T10:00:00.000Z'),
    duplicateOfId: null,
    rating: null,
    ratingComment: null,
    ratedAt: null,
    resolvedAt: null,
    cancelledAt: new Date('2026-12-31T12:00:00.000Z'),
    cancelReason: 'DUPLICADA',
    cancelNote: 'Ya existe otra',
    reopenedCount: 0,
    ...overrides,
  };
}

function detailRow(overrides: Record<string, unknown> = {}) {
  return {
    ...listRow(),
    createdById: 'cit1',
    assignedToId: 'se1',
    duplicateOf: null,
    responses: [],
    ...overrides,
  };
}

function loadRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    status: 'PENDIENTE',
    assignedToId: 'se1',
    createdById: 'cit1',
    deletedAt: null,
    rating: null,
    priority: 'MEDIA',
    duplicateOfId: null,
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

describe('ComplaintsService v5', () => {
  const prisma = {
    complaint: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
      groupBy: jest.fn(),
    },
    complaintType: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    complaintResponse: {
      create: jest.fn(),
    },
    auditLog: {
      findMany: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
  } as any;
  const notifications = { create: jest.fn() } as any;
  const audit = { log: jest.fn() } as any;
  const realtime = {
    emitToStaff: jest.fn(),
    emitToUser: jest.fn(),
    emitToUsers: jest.fn(),
  } as any;

  let service: ComplaintsService;

  beforeEach(() => {
    jest.clearAllMocks();
    notifications.create.mockResolvedValue('n1');
    audit.log.mockResolvedValue(undefined);
    prisma.complaint.update.mockResolvedValue({});
    prisma.user.findMany.mockResolvedValue([]);
    service = new ComplaintsService(
      prisma,
      notifications,
      audit,
      new ComplaintsResponsesService(prisma),
      realtime,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('etiquetas de motivo', () => {
    it('define las 5 etiquetas legibles en español', () => {
      expect(CANCEL_REASON_LABELS).toEqual({
        DUPLICADA: 'Duplicada',
        NO_PROCEDE: 'No procede',
        FUERA_DE_ALCANCE: 'Fuera de alcance',
        RETIRADA_POR_CIUDADANO: 'Retirada por el ciudadano',
        OTRO: 'Otro',
      });
    });
  });

  describe('cancel', () => {
    it('ADMIN anula PENDIENTE asignada: setea ANULADA, motivo, nota, cancelledAt, audita, notifica y emite', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'PENDIENTE' }))
        .mockResolvedValueOnce(
          detailRow({
            status: 'ANULADA',
            cancelReason: 'DUPLICADA',
            cancelNote: 'Ya existe otra',
          }),
        );

      const result = await service.cancel(
        'c1',
        { reason: 'DUPLICADA', note: 'Ya existe otra' },
        actor(),
      );

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          status: 'ANULADA',
          cancelReason: 'DUPLICADA',
          cancelNote: 'Ya existe otra',
          cancelledAt: new Date('2026-12-31T12:00:00.000Z'),
        },
      });
      const updateData = prisma.complaint.update.mock.calls[0][0].data;
      expect(updateData.resolvedAt).toBeUndefined();
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'adm1',
        action: 'complaint.cancel',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { from: 'PENDIENTE', reason: 'DUPLICADA' },
      });
      expect(notifications.create).toHaveBeenCalledTimes(2);
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'cit1',
        complaintId: 'c1',
        message: 'Tu queja fue anulada: Duplicada.',
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'se1',
        complaintId: 'c1',
        message: 'La queja asignada fue anulada: Duplicada.',
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        status: 'ANULADA',
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', 'se1'],
        'complaint.updated',
        { complaintId: 'c1', status: 'ANULADA' },
      );
      expect(result.status).toBe('ANULADA');
      expect(result.cancelReason).toBe('DUPLICADA');
      expect(result.cancelNote).toBe('Ya existe otra');
      expect(result.cancelledAt).toBeInstanceOf(Date);
    });

    it('SUPPORT anula EN_PROCESO sin nota ni asignado: nota null, solo notifica al ciudadano', async () => {
      prisma.complaint.findFirst
        .mockResolvedValueOnce(
          loadRow({ status: 'EN_PROCESO', assignedToId: null }),
        )
        .mockResolvedValueOnce(
          detailRow({
            status: 'ANULADA',
            assignedToId: null,
            assignedTo: null,
            cancelReason: 'NO_PROCEDE',
            cancelNote: null,
          }),
        );

      await service.cancel(
        'c1',
        { reason: 'NO_PROCEDE' },
        actor({ id: 'sup1', role: 'SUPPORT' }),
      );

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          status: 'ANULADA',
          cancelReason: 'NO_PROCEDE',
          cancelNote: null,
          cancelledAt: expect.any(Date),
        },
      });
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          details: { from: 'EN_PROCESO', reason: 'NO_PROCEDE' },
        }),
      );
      expect(notifications.create).toHaveBeenCalledTimes(1);
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'cit1',
        complaintId: 'c1',
        message: 'Tu queja fue anulada: No procede.',
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', null],
        'complaint.updated',
        { complaintId: 'c1', status: 'ANULADA' },
      );
    });

    it('rechaza REALIZADO y ANULADA con 409 y mensaje del contrato', async () => {
      for (const status of ['REALIZADO', 'ANULADA']) {
        prisma.complaint.findFirst.mockResolvedValueOnce(loadRow({ status }));
        await expectAppError(
          service.cancel('c1', { reason: 'DUPLICADA' }, actor()),
          HttpStatus.CONFLICT,
          ErrorCode.CONFLICT,
          'Solo se puede anular una queja pendiente o en proceso',
        );
      }
      expect(prisma.complaint.update).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
      expect(notifications.create).not.toHaveBeenCalled();
    });

    it('rechaza queja inexistente con 404', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(null);
      await expectAppError(
        service.cancel('c1', { reason: 'DUPLICADA' }, actor()),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
    });
  });

  describe('reopen recalcula SLA', () => {
    it('recalcula dueAt = computeDueAt(priority, now), lo persiste y lo emite en complaint.updated', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.findFirst
        .mockResolvedValueOnce(
          loadRow({ status: 'REALIZADO', priority: 'ALTA' }),
        )
        .mockResolvedValueOnce(
          detailRow({
            status: 'EN_PROCESO',
            priority: 'ALTA',
            dueAt: computeDueAt('ALTA', new Date('2026-12-31T12:00:00.000Z')),
          }),
        );

      await service.reopen('c1', actor({ id: 'cit1', role: 'CIUDADANO' }));

      const expectedDueAt = new Date('2027-01-01T12:00:00.000Z');
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          status: 'EN_PROCESO',
          resolvedAt: null,
          reopenedCount: { increment: 1 },
          dueAt: expectedDueAt,
        },
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        status: 'EN_PROCESO',
        dueAt: expectedDueAt,
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', 'se1'],
        'complaint.updated',
        {
          complaintId: 'c1',
          status: 'EN_PROCESO',
          dueAt: expectedDueAt,
        },
      );
    });

    it('buena fe usa MEDIA si priority falta y ANULADA no se reabre', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      const noPriority = loadRow({ status: 'REALIZADO' });
      delete (noPriority as { priority?: string }).priority;
      prisma.complaint.findFirst
        .mockResolvedValueOnce(noPriority)
        .mockResolvedValueOnce(detailRow({ status: 'EN_PROCESO' }));

      await service.reopen('c1', actor({ id: 'cit1', role: 'CIUDADANO' }));

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          status: 'EN_PROCESO',
          resolvedAt: null,
          reopenedCount: { increment: 1 },
          dueAt: new Date('2027-01-03T12:00:00.000Z'),
        },
      });

      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'ANULADA' }),
      );
      await expectAppError(
        service.reopen('c1', actor({ id: 'cit1', role: 'CIUDADANO' })),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'Solo puedes reabrir una queja marcada como realizada',
      );
    });
  });

  describe('acciones bloqueadas en ANULADA', () => {
    const blockedMessage = 'La queja está anulada';

    it('edit rechaza con 409', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'ANULADA' }),
      );
      await expectAppError(
        service.edit('c1', { priority: 'ALTA' }, actor()),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        blockedMessage,
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('duplicate rechaza con 409', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'ANULADA' }),
      );
      await expectAppError(
        service.duplicate('c1', { duplicateOfId: 'orig' }, actor()),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        blockedMessage,
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('assign rechaza con 409', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'ANULADA' }),
      );
      await expectAppError(
        service.assign('c1', { assignedToId: 'se2' }, actor()),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        blockedMessage,
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('unassign rechaza con 409', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'ANULADA' }),
      );
      await expectAppError(
        service.unassign('c1', actor()),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        blockedMessage,
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('addResponse rechaza con 409', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'ANULADA', assignedToId: 'se1' }),
      );
      await expectAppError(
        service.addResponse(
          'c1',
          { response: 'Respuesta' },
          actor({ id: 'se1', role: 'SE' }),
        ),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        blockedMessage,
      );
      expect(prisma.complaintResponse.create).not.toHaveBeenCalled();
    });

    it('changeStatus no permite ninguna transición saliente (403)', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'ANULADA', assignedToId: 'se1' }),
      );
      await expectAppError(
        service.changeStatus(
          'c1',
          { status: 'EN_PROCESO' },
          actor({ id: 'se1', role: 'SE' }),
        ),
        HttpStatus.FORBIDDEN,
        ErrorCode.FORBIDDEN,
        'No puedes realizar esa transición de estado',
      );
    });
  });

  describe('filtros y listas', () => {
    it('findAll status=ANULADA filtra directo e incluye campos de anulación en select', async () => {
      prisma.complaint.findMany.mockResolvedValue([listRow()]);
      prisma.complaint.count.mockResolvedValue(1);

      const result = await service.findAll({ status: 'ANULADA' });

      const args = prisma.complaint.findMany.mock.calls[0][0];
      expect(args.where).toEqual({ deletedAt: null, status: 'ANULADA' });
      expect(args.select.cancelledAt).toBe(true);
      expect(args.select.cancelReason).toBe(true);
      expect(args.select.cancelNote).toBe(true);
      expect(result.data[0]).toMatchObject({
        status: 'ANULADA',
        cancelledAt: expect.any(Date),
        cancelReason: 'DUPLICADA',
        cancelNote: 'Ya existe otra',
      });
    });

    it('unassigned y overdue excluyen ANULADA', async () => {
      prisma.complaint.findMany.mockResolvedValue([]);
      prisma.complaint.count.mockResolvedValue(0);

      await service.findAll({ unassigned: true, overdue: true });

      const where = prisma.complaint.findMany.mock.calls[0][0].where;
      expect(where).toMatchObject({
        deletedAt: null,
        assignedToId: null,
        dueAt: { lt: expect.any(Date) },
        AND: [
          { status: { not: 'ANULADA' } },
          { status: { in: ['PENDIENTE', 'EN_PROCESO'] } },
        ],
      });
    });

    it('findAssigned overdue solo incluye PENDIENTE y EN_PROCESO', async () => {
      prisma.complaint.findMany.mockResolvedValue([]);
      prisma.complaint.count.mockResolvedValue(0);

      await service.findAssigned('se1', { overdue: true });

      const where = prisma.complaint.findMany.mock.calls[0][0].where;
      expect(where).toMatchObject({
        assignedToId: 'se1',
        deletedAt: null,
        dueAt: { lt: expect.any(Date) },
        AND: [{ status: { in: ['PENDIENTE', 'EN_PROCESO'] } }],
      });
    });
  });

  describe('exportCsv', () => {
    it('agrega motivo_anulacion legible al final y vencida no para ANULADA', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.findMany.mockResolvedValue([
        {
          id: 'c1',
          description: 'Anulada con motivo',
          status: 'ANULADA',
          priority: 'ALTA',
          dueAt: new Date('2026-12-30T12:00:00.000Z'),
          type: { name: 'Agua' },
          createdBy: { name: 'Ciu', lastname: 'Dano', ci: '12345678' },
          assignedTo: null,
          createdAt: new Date('2026-12-29T10:00:00.000Z'),
          resolvedAt: null,
          rating: null,
          reopenedCount: 0,
          cancelReason: 'RETIRADA_POR_CIUDADANO',
        },
        {
          id: 'c2',
          description: 'Pendiente normal',
          status: 'PENDIENTE',
          priority: 'MEDIA',
          dueAt: new Date('2027-01-02T12:00:00.000Z'),
          type: { name: 'Luz' },
          createdBy: { name: 'Otro', lastname: 'Ciudadano', ci: '87654321' },
          assignedTo: null,
          createdAt: new Date('2026-12-29T10:00:00.000Z'),
          resolvedAt: null,
          rating: null,
          reopenedCount: 0,
          cancelReason: null,
        },
      ]);

      const result = await service.exportCsv({});

      const lines = result.content.slice(1).split('\n');
      expect(lines[0]).toBe(
        'id,descripcion,tipo,estado,ciudadano,ci,creada,asignada,cerrada,calificacion,reabierta_veces,prioridad,vencida,motivo_anulacion',
      );
      expect(lines[1]).toBe(
        'c1,Anulada con motivo,Agua,ANULADA,Ciu Dano,12345678,2026-12-29T10:00:00.000Z,,,,0,ALTA,no,Retirada por el ciudadano',
      );
      expect(lines[2]).toBe(
        'c2,Pendiente normal,Luz,PENDIENTE,Otro Ciudadano,87654321,2026-12-29T10:00:00.000Z,,,,0,MEDIA,no,',
      );
    });
  });

  describe('analytics', () => {
    it('incluye ANULADA y anuladas; vencidas, sinAsignar y porAgente excluyen ANULADA', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(2);
      prisma.complaint.findMany.mockResolvedValue([]);
      prisma.complaint.groupBy.mockResolvedValue([]);

      const result = await service.analytics();

      expect(result.porEstado).toEqual({
        PENDIENTE: 2,
        EN_PROCESO: 3,
        REALIZADO: 2,
        ANULADA: 3,
      });
      expect(result.anuladas).toBe(3);
      expect(result.vencidas).toBe(1);
      expect(result.sinAsignar.total).toBe(2);
      expect(prisma.complaint.count.mock.calls[4][0].where).toEqual({
        deletedAt: null,
        status: 'ANULADA',
      });
      expect(prisma.complaint.count.mock.calls[6][0].where).toEqual({
        deletedAt: null,
        status: { in: ['PENDIENTE', 'EN_PROCESO'] },
        dueAt: { lt: new Date('2026-12-31T12:00:00.000Z') },
      });
      expect(prisma.complaint.count.mock.calls[7][0].where).toEqual({
        deletedAt: null,
        assignedToId: null,
        status: { not: 'ANULADA' },
      });
      expect(prisma.complaint.findMany.mock.calls[2][0].where).toEqual({
        deletedAt: null,
        assignedToId: null,
        status: { not: 'ANULADA' },
      });
      expect(prisma.complaint.groupBy.mock.calls[2][0].where).toEqual({
        deletedAt: null,
        assignedToId: { not: null },
        status: { not: 'ANULADA' },
      });
      expect(prisma.complaint.groupBy.mock.calls[4][0].where).toEqual({
        deletedAt: null,
        assignedToId: { not: null },
        status: { in: ['PENDIENTE', 'EN_PROCESO'] },
        dueAt: { lt: new Date('2026-12-31T12:00:00.000Z') },
      });
    });
  });

  describe('bulks', () => {
    it('bulkAssign y bulkUnassign omiten ANULADA como skipped', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'se1',
        role: 'SE',
        isActive: true,
        deletedAt: null,
      });
      prisma.complaint.findMany.mockResolvedValue([
        loadRow({ id: 'c1', status: 'ANULADA', assignedToId: null }),
        loadRow({ id: 'c2', status: 'ANULADA', assignedToId: 'se2' }),
      ]);

      const assigned = await service.bulkAssign(
        { ids: ['c1'], assignedToId: 'se1' },
        actor(),
      );
      expect(assigned).toEqual({ updated: 0, skipped: 1 });

      prisma.complaint.findMany.mockResolvedValue([
        loadRow({ id: 'c2', status: 'ANULADA', assignedToId: 'se2' }),
      ]);
      const unassigned = await service.bulkUnassign({ ids: ['c2'] }, actor());
      expect(unassigned).toEqual({ updated: 0, skipped: 1 });
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('bulkDelete sí borra ANULADA (soft delete)', async () => {
      prisma.complaint.findMany.mockResolvedValue([
        loadRow({ id: 'c1', status: 'ANULADA' }),
      ]);

      const result = await service.bulkDelete({ ids: ['c1'] }, actor());

      expect(result).toEqual({ updated: 1, skipped: 0 });
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { deletedAt: expect.any(Date) },
      });
    });
  });
});
