import { HttpStatus } from '@nestjs/common';
import { ComplaintsService } from './complaints.service';
import { ComplaintsResponsesService } from './complaints-responses.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { SLA_HOURS, computeDueAt, isOverdue } from './complaints.constants';
import type { ComplaintAnalytics } from './complaints.types';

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
    status: 'PENDIENTE',
    type: { id: 't1', name: 'Agua' },
    createdBy: { id: 'cit1', name: 'Ciu', lastname: 'Dano' },
    assignedTo: null,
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
    reopenedCount: 0,
    ...overrides,
  };
}

function detailRow(overrides: Record<string, unknown> = {}) {
  return {
    ...listRow(),
    createdById: 'cit1',
    assignedToId: null,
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

function emptyAnalytics(
  overrides: Partial<ComplaintAnalytics> = {},
): ComplaintAnalytics {
  return {
    total: 0,
    porEstado: { PENDIENTE: 0, EN_PROCESO: 0, REALIZADO: 0, ANULADA: 0 },
    porPrioridad: { BAJA: 0, MEDIA: 0, ALTA: 0 },
    porTipo: [],
    promedioResolucionHoras: null,
    promedioCalificacion: null,
    totalCalificadas: 0,
    anuladas: 0,
    reabiertas: 0,
    vencidas: 0,
    sinAsignar: { total: 0, masAntiguas: [] },
    topCiudadanos: [],
    porAgente: [],
    serieUltimos14Dias: [],
    ...overrides,
  };
}

describe('complaints constants', () => {
  it('SLA_HOURS define ALTA 24, MEDIA 72 y BAJA 168', () => {
    expect(SLA_HOURS).toEqual({ ALTA: 24, MEDIA: 72, BAJA: 168 });
  });

  it('computeDueAt suma las horas de SLA a la fecha base', () => {
    const from = new Date('2026-12-01T10:00:00.000Z');
    expect(computeDueAt('ALTA', from).toISOString()).toBe(
      '2026-12-02T10:00:00.000Z',
    );
    expect(computeDueAt('MEDIA', from).toISOString()).toBe(
      '2026-12-04T10:00:00.000Z',
    );
    expect(computeDueAt('BAJA', from).toISOString()).toBe(
      '2026-12-08T10:00:00.000Z',
    );
  });

  it('isOverdue es true solo si dueAt pasado, no REALIZADO y no eliminada', () => {
    const now = new Date('2026-12-31T12:00:00.000Z');
    const past = new Date('2026-12-30T12:00:00.000Z');
    const future = new Date('2027-01-01T12:00:00.000Z');
    expect(isOverdue(past, 'PENDIENTE', null, now)).toBe(true);
    expect(isOverdue(past, 'EN_PROCESO', null, now)).toBe(true);
    expect(isOverdue(past, 'REALIZADO', null, now)).toBe(false);
    expect(isOverdue(past, 'ANULADA', null, now)).toBe(false);
    expect(isOverdue(future, 'PENDIENTE', null, now)).toBe(false);
    expect(isOverdue(null, 'PENDIENTE', null, now)).toBe(false);
    expect(isOverdue(past, 'PENDIENTE', new Date(), now)).toBe(false);
  });
});

describe('ComplaintsService v4', () => {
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

  describe('create', () => {
    it('nace MEDIA con dueAt de 72h y notifica a SUPPORT/ADMIN activos con Nueva queja recibida: tipo.', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaintType.findFirst.mockResolvedValue({
        id: 't1',
        name: 'Agua',
        active: true,
      });
      prisma.complaint.create.mockImplementation(({ data }: any) =>
        Promise.resolve(
          listRow({
            description: data.description,
            status: data.status,
            priority: data.priority,
            dueAt: data.dueAt,
          }),
        ),
      );
      prisma.user.findMany.mockResolvedValue([{ id: 'sup1' }, { id: 'adm1' }]);

      const result = await service.create('cit1', {
        description: 'Descripcion valida de queja',
        typeId: 't1',
      });

      const args = prisma.complaint.create.mock.calls[0][0];
      expect(args.data).toMatchObject({
        priority: 'MEDIA',
        dueAt: new Date('2027-01-03T12:00:00.000Z'),
      });
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: {
          role: { in: ['SUPPORT', 'ADMIN'] },
          isActive: true,
          deletedAt: null,
        },
        select: { id: true },
      });
      expect(notifications.create).toHaveBeenCalledTimes(2);
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'sup1',
        complaintId: 'c1',
        message: 'Nueva queja recibida: Agua.',
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'adm1',
        complaintId: 'c1',
        message: 'Nueva queja recibida: Agua.',
      });
      expect(result.priority).toBe('MEDIA');
      expect(result.dueAt).toEqual(new Date('2027-01-03T12:00:00.000Z'));
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.created', {
        complaint: result,
      });
    });
  });

  describe('edit', () => {
    it('cambia prioridad, recalcula dueAt desde now, audita complaint.edit y emite complaint.updated', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ priority: 'MEDIA' }))
        .mockResolvedValueOnce(
          detailRow({
            priority: 'ALTA',
            dueAt: new Date('2027-01-01T12:00:00.000Z'),
          }),
        );

      const result = await service.edit('c1', { priority: 'ALTA' }, actor());

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          priority: 'ALTA',
          dueAt: new Date('2027-01-01T12:00:00.000Z'),
        },
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'adm1',
        action: 'complaint.edit',
        entityType: 'Complaint',
        entityId: 'c1',
        details: {
          fields: ['priority', 'dueAt'],
          fromPriority: 'MEDIA',
          toPriority: 'ALTA',
        },
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        priority: 'ALTA',
        dueAt: new Date('2027-01-01T12:00:00.000Z'),
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', 'se1'],
        'complaint.updated',
        {
          complaintId: 'c1',
          priority: 'ALTA',
          dueAt: new Date('2027-01-01T12:00:00.000Z'),
        },
      );
      expect(result.priority).toBe('ALTA');
    });

    it('edita descripción y tipo activo sin recalcular dueAt', async () => {
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow())
        .mockResolvedValueOnce(detailRow({ description: 'Nueva descripcion' }));
      prisma.complaintType.findFirst.mockResolvedValue({
        id: 't2',
        active: true,
      });

      await service.edit(
        'c1',
        { description: 'Nueva descripcion', typeId: 't2' },
        actor(),
      );

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { description: 'Nueva descripcion', typeId: 't2' },
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
      });
    });

    it('SUPPORT puede cambiar solo la prioridad', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ priority: 'MEDIA' }))
        .mockResolvedValueOnce(
          detailRow({
            priority: 'ALTA',
            dueAt: new Date('2027-01-01T12:00:00.000Z'),
          }),
        );

      const support = actor({ id: 'sup1', role: 'SUPPORT' });
      const result = await service.edit('c1', { priority: 'ALTA' }, support);

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          priority: 'ALTA',
          dueAt: new Date('2027-01-01T12:00:00.000Z'),
        },
      });
      expect(result.priority).toBe('ALTA');
    });

    it('SUPPORT no puede editar descripción ni tipo (403)', async () => {
      const support = actor({ id: 'sup1', role: 'SUPPORT' });

      await expectAppError(
        service.edit('c1', { description: 'Nueva descripcion' }, support),
        HttpStatus.FORBIDDEN,
        ErrorCode.FORBIDDEN,
        'Solo un administrador puede editar la descripción o el tipo de la queja',
      );
      await expectAppError(
        service.edit('c1', { typeId: 't2' }, support),
        HttpStatus.FORBIDDEN,
        ErrorCode.FORBIDDEN,
        'Solo un administrador puede editar la descripción o el tipo de la queja',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('rechaza body vacío con 400', async () => {
      await expectAppError(
        service.edit('c1', {}, actor()),
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_ERROR,
        'Debes indicar al menos un campo para editar',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('rechaza tipo inactivo con 400', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(loadRow());
      prisma.complaintType.findFirst.mockResolvedValue(null);

      await expectAppError(
        service.edit('c1', { typeId: 't-inactivo' }, actor()),
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_ERROR,
        'El tipo de queja no existe o está inactivo',
      );
    });
  });

  describe('duplicate', () => {
    it('marca duplicada, REALIZADO con resolvedAt, audita, notifica al ciudadano y emite', async () => {
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ duplicateOfId: null }))
        .mockResolvedValueOnce({ id: 'orig' })
        .mockResolvedValueOnce(
          detailRow({
            status: 'REALIZADO',
            duplicateOfId: 'orig',
            duplicateOf: { id: 'orig', description: 'Original' },
            resolvedAt: new Date(),
          }),
        );

      const result = await service.duplicate(
        'c1',
        { duplicateOfId: 'orig' },
        actor(),
      );

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          duplicateOfId: 'orig',
          status: 'REALIZADO',
          resolvedAt: expect.any(Date),
        },
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'adm1',
        action: 'complaint.duplicate',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { duplicateOfId: 'orig' },
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'cit1',
        complaintId: 'c1',
        message: 'Tu queja se marcó como duplicada de otra.',
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        status: 'REALIZADO',
        duplicateOfId: 'orig',
      });
      expect(result.duplicateOf).toEqual({
        id: 'orig',
        description: 'Original',
      });
      expect(result.duplicateOfId).toBe('orig');
    });

    it('rechaza duplicarse a sí misma con 400', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(loadRow());
      await expectAppError(
        service.duplicate('c1', { duplicateOfId: 'c1' }, actor()),
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_ERROR,
        'No puedes marcar una queja como duplicada de sí misma',
      );
    });

    it('rechaza si ya es duplicada con 409', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ duplicateOfId: 'orig' }),
      );
      await expectAppError(
        service.duplicate('c1', { duplicateOfId: 'orig2' }, actor()),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'La queja ya fue marcada como duplicada',
      );
    });

    it('rechaza original inexistente o eliminada con 404', async () => {
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ duplicateOfId: null }))
        .mockResolvedValueOnce(null);
      await expectAppError(
        service.duplicate('c1', { duplicateOfId: 'orig' }, actor()),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
    });
  });

  describe('bulkAssign', () => {
    it('asigna no finalizadas, salta finalizadas/ya asignadas/inexistentes y devuelve updated/skipped', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'se1',
        role: 'SE',
        isActive: true,
        deletedAt: null,
      });
      prisma.complaint.findMany.mockResolvedValue([
        loadRow({ id: 'c1', status: 'PENDIENTE', assignedToId: null }),
        loadRow({ id: 'c2', status: 'REALIZADO', assignedToId: null }),
        loadRow({ id: 'c3', status: 'EN_PROCESO', assignedToId: 'se1' }),
      ]);

      const result = await service.bulkAssign(
        {
          ids: ['c1', 'c2', 'c3', 'c-inexistente'],
          assignedToId: 'se1',
        },
        actor({ id: 'sup1', role: 'SUPPORT' }),
      );

      expect(result).toEqual({ updated: 1, skipped: 3 });
      expect(prisma.complaint.update).toHaveBeenCalledTimes(1);
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { assignedToId: 'se1' },
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'se1',
        complaintId: 'c1',
        message: 'Se te asignó una nueva queja.',
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'sup1',
        action: 'complaint.assign',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { assignedToId: 'se1' },
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        assignedToId: 'se1',
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', null, 'se1'],
        'complaint.updated',
        { complaintId: 'c1', assignedToId: 'se1' },
      );
    });

    it('valida que el destino sea SE activo con 400', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u2',
        role: 'CIUDADANO',
        isActive: true,
        deletedAt: null,
      });
      await expectAppError(
        service.bulkAssign({ ids: ['c1'], assignedToId: 'u2' }, actor()),
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_ERROR,
        'El usuario asignado debe ser un agente SE activo',
      );
      expect(prisma.complaint.findMany).not.toHaveBeenCalled();
    });
  });

  describe('bulkUnassign', () => {
    it('desasigna asignadas no finalizadas, notifica al previo y audita cada una', async () => {
      prisma.complaint.findMany.mockResolvedValue([
        loadRow({ id: 'c1', status: 'PENDIENTE', assignedToId: 'se1' }),
        loadRow({ id: 'c2', status: 'REALIZADO', assignedToId: 'se1' }),
        loadRow({ id: 'c3', status: 'PENDIENTE', assignedToId: null }),
      ]);

      const result = await service.bulkUnassign(
        { ids: ['c1', 'c2', 'c3'] },
        actor(),
      );

      expect(result).toEqual({ updated: 1, skipped: 2 });
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { assignedToId: null },
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'se1',
        complaintId: 'c1',
        message: 'Se te desasignó una queja.',
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'adm1',
        action: 'complaint.unassign',
        entityType: 'Complaint',
        entityId: 'c1',
      });
    });
  });

  describe('bulkDelete', () => {
    it('hace soft delete de existentes no borradas, audita complaint.delete y emite', async () => {
      prisma.complaint.findMany.mockResolvedValue([
        loadRow({ id: 'c1' }),
        loadRow({ id: 'c2' }),
      ]);

      const result = await service.bulkDelete(
        { ids: ['c1', 'c2', 'c3'] },
        actor(),
      );

      expect(result).toEqual({ updated: 2, skipped: 1 });
      expect(prisma.complaint.update).toHaveBeenCalledTimes(2);
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { deletedAt: expect.any(Date) },
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'adm1',
        action: 'complaint.delete',
        entityType: 'Complaint',
        entityId: 'c1',
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        deleted: true,
      });
    });
  });

  describe('list filters and sorting', () => {
    it('findAll aplica priority, unassigned, overdue, createdById y sort con tiebreaker id', async () => {
      prisma.complaint.findMany.mockResolvedValue([listRow()]);
      prisma.complaint.count.mockResolvedValue(1);

      await service.findAll({
        priority: 'ALTA',
        unassigned: true,
        overdue: true,
        createdById: 'cit1',
        sort: 'priority',
        order: 'asc',
      });

      const args = prisma.complaint.findMany.mock.calls[0][0];
      expect(args.where).toMatchObject({
        deletedAt: null,
        priority: 'ALTA',
        assignedToId: null,
        createdById: 'cit1',
        dueAt: { lt: expect.any(Date) },
        AND: [
          { status: { not: 'ANULADA' } },
          { status: { in: ['PENDIENTE', 'EN_PROCESO'] } },
        ],
      });
      expect(args.orderBy).toEqual([{ priority: 'asc' }, { id: 'asc' }]);
      expect(args.select.priority).toBe(true);
      expect(args.select.dueAt).toBe(true);
      expect(args.select.duplicateOfId).toBe(true);
    });

    it('findAll acepta sort dueAt, status, createdAt y updatedAt', async () => {
      prisma.complaint.findMany.mockResolvedValue([]);
      prisma.complaint.count.mockResolvedValue(0);

      for (const sort of ['dueAt', 'status', 'createdAt', 'updatedAt']) {
        await service.findAll({ sort, order: 'desc' });
      }

      const orders = prisma.complaint.findMany.mock.calls.map(
        ([arg]: any[]) => arg.orderBy,
      );
      expect(orders).toEqual([
        [{ dueAt: 'desc' }, { id: 'desc' }],
        [{ status: 'desc' }, { id: 'desc' }],
        [{ createdAt: 'desc' }, { id: 'desc' }],
        [{ updatedAt: 'desc' }, { id: 'desc' }],
      ]);
    });

    it('findAssigned aplica priority, overdue y sort/order', async () => {
      prisma.complaint.findMany.mockResolvedValue([listRow()]);
      prisma.complaint.count.mockResolvedValue(1);

      await service.findAssigned('se1', {
        priority: 'BAJA',
        overdue: true,
        sort: 'status',
        order: 'asc',
      });

      const args = prisma.complaint.findMany.mock.calls[0][0];
      expect(args.where).toEqual({
        assignedToId: 'se1',
        deletedAt: null,
        priority: 'BAJA',
        dueAt: { lt: expect.any(Date) },
        AND: [{ status: { in: ['PENDIENTE', 'EN_PROCESO'] } }],
      });
      expect(args.orderBy).toEqual([{ status: 'asc' }, { id: 'asc' }]);
    });

    it('findOne devuelve detail con duplicateOf', async () => {
      prisma.complaint.findFirst.mockResolvedValue(
        detailRow({
          createdById: 'cit1',
          assignedToId: 'se1',
          duplicateOfId: 'orig',
          duplicateOf: { id: 'orig', description: 'Original' },
        }),
      );

      const result = await service.findOne('c1', actor());

      expect(result.duplicateOf).toEqual({
        id: 'orig',
        description: 'Original',
      });
      const args = prisma.complaint.findFirst.mock.calls[0][0];
      expect(args.select.duplicateOf).toEqual({
        select: { id: true, description: true },
      });
    });
  });

  describe('exportCsv', () => {
    it('agrega columnas prioridad y vencida (sí/no) y respeta filtros nuevos', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.findMany.mockResolvedValue([
        {
          id: 'c1',
          description: 'Vencida con, coma',
          status: 'PENDIENTE',
          priority: 'ALTA',
          dueAt: new Date('2026-12-30T12:00:00.000Z'),
          type: { name: 'Agua' },
          createdBy: { name: 'Ciu', lastname: 'Dano', ci: '12345678' },
          assignedTo: null,
          createdAt: new Date('2026-12-29T10:00:00.000Z'),
          resolvedAt: null,
          rating: null,
          reopenedCount: 0,
        },
        {
          id: 'c2',
          description: 'Resuelta',
          status: 'REALIZADO',
          priority: 'BAJA',
          dueAt: new Date('2026-12-30T12:00:00.000Z'),
          type: { name: 'Luz' },
          createdBy: { name: 'Otro', lastname: 'Ciudadano', ci: '87654321' },
          assignedTo: null,
          createdAt: new Date('2026-12-29T10:00:00.000Z'),
          resolvedAt: new Date('2026-12-30T10:00:00.000Z'),
          rating: 5,
          reopenedCount: 0,
        },
      ]);

      const result = await service.exportCsv({
        priority: 'ALTA',
        overdue: true,
        unassigned: true,
        createdById: 'cit1',
      });

      const args = prisma.complaint.findMany.mock.calls[0][0];
      expect(args.where).toMatchObject({
        deletedAt: null,
        priority: 'ALTA',
        assignedToId: null,
        createdById: 'cit1',
        dueAt: { lt: expect.any(Date) },
        AND: [
          { status: { not: 'ANULADA' } },
          { status: { in: ['PENDIENTE', 'EN_PROCESO'] } },
        ],
      });
      const lines = result.content.slice(1).split('\n');
      expect(lines[0]).toBe(
        'id,descripcion,tipo,estado,ciudadano,ci,creada,asignada,cerrada,calificacion,reabierta_veces,prioridad,vencida,motivo_anulacion',
      );
      expect(lines[1]).toBe(
        'c1,"Vencida con, coma",Agua,PENDIENTE,Ciu Dano,12345678,2026-12-29T10:00:00.000Z,,,,0,ALTA,sí,',
      );
      expect(lines[2]).toBe(
        'c2,Resuelta,Luz,REALIZADO,Otro Ciudadano,87654321,2026-12-29T10:00:00.000Z,,2026-12-30T10:00:00.000Z,5,0,BAJA,no,',
      );
    });
  });

  describe('analytics', () => {
    it('con from/to filtra createdAt en rango, serie de days días y nuevos campos', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.count.mockResolvedValue(0);
      prisma.complaint.findMany.mockResolvedValue([]);
      prisma.complaint.groupBy.mockResolvedValue([]);

      const from = '2026-12-01T00:00:00.000Z';
      const to = '2026-12-31T23:59:59.999Z';
      const result = await service.analytics({ from, to, days: 7 });

      expect(prisma.complaint.count.mock.calls[0][0].where).toEqual({
        deletedAt: null,
        createdAt: { gte: new Date(from), lte: new Date(to) },
      });
      expect(result.serieUltimos14Dias).toHaveLength(7);
      expect(result.serieUltimos14Dias[0].date).toBe('2026-12-25');
      expect(result.serieUltimos14Dias[6].date).toBe('2026-12-31');
      expect(result.porPrioridad).toEqual({ BAJA: 0, MEDIA: 0, ALTA: 0 });
      expect(result.vencidas).toBe(0);
      expect(result.sinAsignar).toEqual({ total: 0, masAntiguas: [] });
      expect(result.topCiudadanos).toEqual([]);
      const recentCall = prisma.complaint.findMany.mock.calls[3][0];
      expect(recentCall.where).toEqual({
        deletedAt: null,
        createdAt: { gte: new Date('2026-12-25T00:00:00.000Z') },
      });
    });

    it('rechaza rango inválido con 400 sin consultar', async () => {
      await expectAppError(
        service.analytics({
          from: '2026-02-01T00:00:00.000Z',
          to: '2026-01-01T00:00:00.000Z',
        }),
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_ERROR,
        'El rango de fechas no es válido',
      );
      expect(prisma.complaint.count).not.toHaveBeenCalled();
    });
  });

  describe('exportAnalyticsCsv', () => {
    it('genera analitica-YYYYMMDD.csv con BOM y secciones KPI, Por tipo, Por agente y Por prioridad', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      const analyticsSpy = jest.spyOn(service, 'analytics').mockResolvedValue(
        emptyAnalytics({
          total: 10,
          porEstado: { PENDIENTE: 3, EN_PROCESO: 4, REALIZADO: 2, ANULADA: 1 },
          anuladas: 1,
          porPrioridad: { BAJA: 3, MEDIA: 5, ALTA: 2 },
          porTipo: [{ id: 't1', name: 'Agua, potable', count: 4 }],
          vencidas: 1,
          reabiertas: 2,
          sinAsignar: { total: 2, masAntiguas: [] },
          porAgente: [
            {
              id: 'se1',
              name: 'Ana',
              lastname: 'Agente',
              asignadas: 4,
              resueltas: 2,
              vencidas: 1,
            },
          ],
        }),
      );

      const result = await service.exportAnalyticsCsv({
        from: '2026-12-01T00:00:00.000Z',
      });

      expect(result.filename).toBe('analitica-20261231.csv');
      expect(result.content.startsWith('\uFEFF')).toBe(true);
      const lines = result.content.slice(1).split('\n');
      expect(lines[0]).toBe('clave,valor');
      expect(lines).toContain('total,10');
      expect(lines).toContain('vencidas,1');
      expect(lines).toContain('realizado,2');
      expect(lines).toContain('anuladas,1');
      expect(lines).toContain('Por tipo');
      expect(lines).toContain('id,nombre,total');
      expect(lines).toContain('t1,"Agua, potable",4');
      expect(lines).toContain('Por agente');
      expect(lines).toContain(
        'id,nombre,apellido,asignadas,resueltas,vencidas',
      );
      expect(lines).toContain('se1,Ana,Agente,4,2,1');
      expect(lines).toContain('Por prioridad');
      expect(lines).toContain('prioridad,total');
      expect(lines).toContain('ALTA,2');
      expect(analyticsSpy).toHaveBeenCalledWith({
        from: '2026-12-01T00:00:00.000Z',
      });
    });
  });
});
