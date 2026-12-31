import { HttpStatus } from '@nestjs/common';
import { ComplaintsService } from './complaints.service';
import { ComplaintsResponsesService } from './complaints-responses.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { escapeLike } from '../../common/utils/like.util';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';

function user(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'cit1',
    email: 'cit1@quejas.local',
    name: 'Ciu',
    lastname: 'Dano',
    role: 'CIUDADANO',
    mustChangePassword: false,
    ...overrides,
  };
}

function loadRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    status: 'REALIZADO',
    assignedToId: 'se1',
    createdById: 'cit1',
    deletedAt: null,
    rating: null,
    ...overrides,
  };
}

function detailRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    description: 'Descripcion valida de queja',
    status: 'REALIZADO',
    type: { id: 't1', name: 'Agua' },
    createdBy: { id: 'cit1', name: 'Ciu', lastname: 'Dano' },
    assignedTo: { id: 'se1', name: 'Ana', lastname: 'Agente' },
    locationLat: null,
    locationLon: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T11:00:00.000Z'),
    createdById: 'cit1',
    assignedToId: 'se1',
    rating: null,
    ratingComment: null,
    ratedAt: null,
    resolvedAt: new Date('2026-12-02T10:00:00.000Z'),
    reopenedCount: 0,
    responses: [],
    ...overrides,
  };
}

function messageRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'm1',
    body: 'Hola',
    createdAt: new Date('2026-12-03T10:00:00.000Z'),
    author: { id: 'cit1', name: 'Ciu', lastname: 'Dano' },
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

describe('ComplaintsService v3', () => {
  const prisma = {
    complaint: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
      groupBy: jest.fn(),
    },
    complaintMessage: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    complaintType: {
      findMany: jest.fn(),
    },
    auditLog: {
      findMany: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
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

  describe('reopen', () => {
    it('dueño reabre REALIZADO: pasa a EN_PROCESO, limpia resolvedAt, incrementa reopenedCount, audita, emite y notifica al asignado', async () => {
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'REALIZADO' }))
        .mockResolvedValueOnce(
          detailRow({
            status: 'EN_PROCESO',
            resolvedAt: null,
            reopenedCount: 1,
          }),
        );

      const result = await service.reopen('c1', user());

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          status: 'EN_PROCESO',
          resolvedAt: null,
          reopenedCount: { increment: 1 },
          dueAt: expect.any(Date),
        },
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'cit1',
        action: 'complaint.reopen',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { from: 'REALIZADO', to: 'EN_PROCESO' },
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'se1',
        complaintId: 'c1',
        message: 'El ciudadano reabrió la queja.',
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        status: 'EN_PROCESO',
        dueAt: expect.any(Date),
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', 'se1'],
        'complaint.updated',
        {
          complaintId: 'c1',
          status: 'EN_PROCESO',
          dueAt: expect.any(Date),
        },
      );
      expect(result).toMatchObject({
        id: 'c1',
        status: 'EN_PROCESO',
        reopenedCount: 1,
      });
    });

    it('reabrir queja no REALIZADO responde 409', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'EN_PROCESO' }),
      );

      await expectAppError(
        service.reopen('c1', user()),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'Solo puedes reabrir una queja marcada como realizada',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('reabrir queja de otro ciudadano responde 404', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ createdById: 'otro' }),
      );

      await expectAppError(
        service.reopen('c1', user()),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('reabrir sin asignado no notifica a nadie y devuelve detalle', async () => {
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ assignedToId: null }))
        .mockResolvedValueOnce(
          detailRow({
            status: 'EN_PROCESO',
            assignedToId: null,
            assignedTo: null,
            resolvedAt: null,
            reopenedCount: 1,
          }),
        );

      const result = await service.reopen('c1', user());

      expect(notifications.create).not.toHaveBeenCalled();
      expect(result.assignedTo).toBeNull();
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', null],
        'complaint.updated',
        {
          complaintId: 'c1',
          status: 'EN_PROCESO',
          dueAt: expect.any(Date),
        },
      );
    });
  });

  describe('rating', () => {
    it('dueño califica queja REALIZADO: guarda rating, comentario, ratedAt, audita y emite a staff', async () => {
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'REALIZADO', rating: null }))
        .mockResolvedValueOnce(
          detailRow({
            rating: 4,
            ratingComment: 'Buen servicio',
            ratedAt: new Date(),
          }),
        );

      const result = await service.rate(
        'c1',
        { rating: 4, comment: 'Buen servicio' },
        user(),
      );

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          rating: 4,
          ratingComment: 'Buen servicio',
          ratedAt: expect.any(Date),
        },
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'cit1',
        action: 'complaint.rating',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { rating: 4 },
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
      });
      expect(realtime.emitToUsers).not.toHaveBeenCalled();
      expect(result.rating).toBe(4);
    });

    it('calificar sin comentario guarda ratingComment null', async () => {
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'REALIZADO', rating: null }))
        .mockResolvedValueOnce(detailRow({ rating: 5 }));

      await service.rate('c1', { rating: 5 }, user());

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          rating: 5,
          ratingComment: null,
          ratedAt: expect.any(Date),
        },
      });
    });

    it('calificar queja no REALIZADO responde 409', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'EN_PROCESO', rating: null }),
      );

      await expectAppError(
        service.rate('c1', { rating: 5 }, user()),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'Solo puedes calificar una queja resuelta',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('calificar queja ya calificada responde 409', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'REALIZADO', rating: 5 }),
      );

      await expectAppError(
        service.rate('c1', { rating: 4 }, user()),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'Ya calificaste esta queja',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('calificar queja ajena responde 404', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ createdById: 'otro', rating: null }),
      );

      await expectAppError(
        service.rate('c1', { rating: 5 }, user()),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
    });
  });

  describe('messages', () => {
    it('dueño crea mensaje: guarda autor, audita, emite a staff y usuarios y notifica al asignado', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(loadRow());
      prisma.complaintMessage.create.mockResolvedValue(messageRow());

      const result = await service.createMessage(
        'c1',
        { body: 'Hola' },
        user(),
      );

      expect(prisma.complaintMessage.create).toHaveBeenCalledWith({
        data: { complaintId: 'c1', authorId: 'cit1', body: 'Hola' },
        select: {
          id: true,
          body: true,
          createdAt: true,
          author: { select: { id: true, name: true, lastname: true } },
        },
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'cit1',
        action: 'complaint.message',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { messageId: 'm1' },
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'se1',
        complaintId: 'c1',
        message: 'Nuevo mensaje del ciudadano en la queja.',
      });
      const payload = {
        complaintId: 'c1',
        message: {
          id: 'm1',
          body: 'Hola',
          createdAt: new Date('2026-12-03T10:00:00.000Z'),
          author: { id: 'cit1', name: 'Ciu', lastname: 'Dano' },
        },
      };
      expect(realtime.emitToStaff).toHaveBeenCalledWith(
        'complaint.message.created',
        payload,
      );
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', 'se1'],
        'complaint.message.created',
        payload,
      );
      expect(result).toEqual(payload.message);
    });

    it('crear mensaje en queja ajena responde 404 y no crea ni emite', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ createdById: 'otro' }),
      );

      await expectAppError(
        service.createMessage('c1', { body: 'Hola' }, user()),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
      expect(prisma.complaintMessage.create).not.toHaveBeenCalled();
      expect(realtime.emitToStaff).not.toHaveBeenCalled();
    });

    it('listMessages devuelve mensajes asc con autor y respeta acceso por rol', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(loadRow());
      prisma.complaintMessage.findMany.mockResolvedValue([
        messageRow(),
        messageRow({ id: 'm2', body: 'Segundo' }),
      ]);

      const result = await service.listMessages(
        'c1',
        user({ id: 'admin1', role: 'ADMIN' }),
      );

      expect(prisma.complaintMessage.findMany).toHaveBeenCalledWith({
        where: { complaintId: 'c1' },
        select: {
          id: true,
          body: true,
          createdAt: true,
          author: { select: { id: true, name: true, lastname: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toHaveLength(2);
      expect(result[1]).toEqual({
        id: 'm2',
        body: 'Segundo',
        createdAt: new Date('2026-12-03T10:00:00.000Z'),
        author: { id: 'cit1', name: 'Ciu', lastname: 'Dano' },
      });
    });

    it('listMessages para SE no asignado o ciudadano ajeno responde 404', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ createdById: 'otro', assignedToId: 'se-otro' }),
      );
      await expectAppError(
        service.listMessages('c1', user({ id: 'se1', role: 'SE' })),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );

      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ createdById: 'otro', assignedToId: 'se1' }),
      );
      await expectAppError(
        service.listMessages('c1', user({ id: 'cit1', role: 'CIUDADANO' })),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
      expect(prisma.complaintMessage.findMany).not.toHaveBeenCalled();
    });
  });

  describe('history', () => {
    it('mapea AuditLog asc con actor { id, name, lastname } o null y details objeto', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(loadRow());
      prisma.auditLog.findMany.mockResolvedValue([
        {
          id: 'a1',
          action: 'complaint.status',
          actorId: 'se1',
          details: { from: 'PENDIENTE', to: 'EN_PROCESO' },
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
        },
        {
          id: 'a2',
          action: 'complaint.reopen',
          actorId: null,
          details: null,
          createdAt: new Date('2026-12-02T10:00:00.000Z'),
        },
      ]);
      prisma.user.findMany.mockResolvedValue([
        { id: 'se1', name: 'Ana', lastname: 'Agente' },
      ]);

      const result = await service.history(
        'c1',
        user({ id: 'admin1', role: 'ADMIN' }),
      );

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
        where: { entityType: 'Complaint', entityId: 'c1' },
        select: {
          id: true,
          action: true,
          actorId: true,
          details: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { id: { in: ['se1'] } },
        select: { id: true, name: true, lastname: true },
      });
      expect(result).toEqual([
        {
          id: 'a1',
          action: 'complaint.status',
          actor: { id: 'se1', name: 'Ana', lastname: 'Agente' },
          details: { from: 'PENDIENTE', to: 'EN_PROCESO' },
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
        },
        {
          id: 'a2',
          action: 'complaint.reopen',
          actor: null,
          details: null,
          createdAt: new Date('2026-12-02T10:00:00.000Z'),
        },
      ]);
    });

    it('history niega ciudadano ajeno con 404 sin consultar auditoría', async () => {
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ createdById: 'otro' }),
      );

      await expectAppError(
        service.history('c1', user()),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
      expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
    });
  });

  describe('exportCsv', () => {
    it('genera CSV con BOM, encabezados, celdas escapadas sin saltos crudos, filtros y límite 5000', async () => {
      prisma.complaint.findMany.mockResolvedValue([
        {
          id: 'c1',
          description: 'Tiene, coma y "comillas"\ny salto',
          status: 'REALIZADO',
          type: { name: 'Agua' },
          createdBy: { name: 'Ciu', lastname: 'Dano', ci: '12345678' },
          assignedTo: { name: 'Ana', lastname: 'Agente' },
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
          resolvedAt: new Date('2026-12-02T12:00:00.000Z'),
          rating: 5,
          reopenedCount: 2,
        },
        {
          id: 'c2',
          description: 'Sin comillas',
          status: 'PENDIENTE',
          type: { name: 'Luz' },
          createdBy: { name: 'Otro', lastname: 'Ciudadano', ci: '87654321' },
          assignedTo: null,
          createdAt: new Date('2026-12-03T10:00:00.000Z'),
          resolvedAt: null,
          rating: null,
          reopenedCount: 0,
        },
      ]);

      const from = '2026-01-01T00:00:00.000Z';
      const to = '2026-12-31T23:59:59.999Z';
      const result = await service.exportCsv({
        status: 'REALIZADO',
        typeId: 't1',
        assignedToId: 'se1',
        q: '50%_a',
        from,
        to,
        sort: 'updatedAt',
        order: 'asc',
      });

      const args = prisma.complaint.findMany.mock.calls[0][0];
      expect(args.where).toEqual({
        deletedAt: null,
        status: 'REALIZADO',
        typeId: 't1',
        assignedToId: 'se1',
        description: { contains: escapeLike('50%_a') },
        createdAt: { gte: new Date(from), lte: new Date(to) },
      });
      expect(args.orderBy).toEqual([{ updatedAt: 'asc' }, { id: 'asc' }]);
      expect(args.take).toBe(5000);

      expect(result.filename).toMatch(/^quejas-\d{8}-\d{4}\.csv$/);
      expect(result.content.startsWith('\uFEFF')).toBe(true);
      const lines = result.content.slice(1).split('\n');
      expect(lines[0]).toBe(
        'id,descripcion,tipo,estado,ciudadano,ci,creada,asignada,cerrada,calificacion,reabierta_veces,prioridad,vencida,motivo_anulacion',
      );
      expect(lines[1]).toBe(
        'c1,"Tiene, coma y ""comillas"" y salto",Agua,REALIZADO,Ciu Dano,12345678,2026-12-01T10:00:00.000Z,Ana Agente,2026-12-02T12:00:00.000Z,5,2,MEDIA,no,',
      );
      expect(lines[2]).toBe(
        'c2,Sin comillas,Luz,PENDIENTE,Otro Ciudadano,87654321,2026-12-03T10:00:00.000Z,,,,0,MEDIA,no,',
      );
      expect(result.content).not.toMatch(/\r/);
    });

    it('export rechaza from mayor que to con 400', async () => {
      await expectAppError(
        service.exportCsv({
          from: '2026-02-01T00:00:00.000Z',
          to: '2026-01-01T00:00:00.000Z',
        }),
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_ERROR,
        'El rango de fechas no es válido',
      );
      expect(prisma.complaint.findMany).not.toHaveBeenCalled();
    });
  });

  describe('analytics', () => {
    it('calcula totales, promedios, porTipo, porAgente y serie de 14 días', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(2);
      prisma.complaint.findMany
        .mockResolvedValueOnce([
          {
            createdAt: new Date('2026-12-01T00:00:00.000Z'),
            resolvedAt: new Date('2026-12-01T03:00:00.000Z'),
          },
          {
            createdAt: new Date('2026-12-02T00:00:00.000Z'),
            resolvedAt: new Date('2026-12-02T02:00:00.000Z'),
          },
        ])
        .mockResolvedValueOnce([{ rating: 4 }, { rating: 5 }])
        .mockResolvedValueOnce([
          {
            id: 'u1',
            description: 'Sin asignar antigua',
            priority: 'ALTA',
            dueAt: null,
            createdAt: new Date('2026-12-01T00:00:00.000Z'),
          },
        ])
        .mockResolvedValueOnce([
          { createdAt: new Date('2026-12-31T01:00:00.000Z') },
          { createdAt: new Date('2026-12-31T05:00:00.000Z') },
          { createdAt: new Date('2026-12-30T23:00:00.000Z') },
        ]);
      prisma.complaint.groupBy
        .mockResolvedValueOnce([
          { priority: 'ALTA', _count: { _all: 2 } },
          { priority: 'MEDIA', _count: { _all: 5 } },
          { priority: 'BAJA', _count: { _all: 3 } },
        ])
        .mockResolvedValueOnce([
          { typeId: 't1', _count: { _all: 2 } },
          { typeId: 't2', _count: { _all: 5 } },
        ])
        .mockResolvedValueOnce([
          { assignedToId: 'se1', _count: { _all: 4 } },
          { assignedToId: 'se2', _count: { _all: 1 } },
        ])
        .mockResolvedValueOnce([
          { assignedToId: 'se1', _count: { _all: 2 } },
          { assignedToId: 'se2', _count: { _all: 1 } },
        ])
        .mockResolvedValueOnce([{ assignedToId: 'se1', _count: { _all: 1 } }])
        .mockResolvedValueOnce([
          { createdById: 'cit1', _count: { _all: 4 } },
          { createdById: 'cit2', _count: { _all: 1 } },
        ]);
      prisma.complaintType.findMany.mockResolvedValue([
        { id: 't1', name: 'Agua' },
        { id: 't2', name: 'Luz' },
      ]);
      prisma.user.findMany
        .mockResolvedValueOnce([
          { id: 'se1', name: 'Ana', lastname: 'Agente' },
          { id: 'se2', name: 'Beto', lastname: 'Agente' },
        ])
        .mockResolvedValueOnce([
          { id: 'cit1', name: 'Ciu', lastname: 'Uno' },
          { id: 'cit2', name: 'Ciu', lastname: 'Dos' },
        ]);

      const result = await service.analytics();

      expect(result.total).toBe(10);
      expect(result.porEstado).toEqual({
        PENDIENTE: 3,
        EN_PROCESO: 4,
        REALIZADO: 3,
        ANULADA: 1,
      });
      expect(result.anuladas).toBe(1);
      expect(result.porPrioridad).toEqual({
        BAJA: 3,
        MEDIA: 5,
        ALTA: 2,
      });
      expect(result.promedioResolucionHoras).toBe(2.5);
      expect(result.promedioCalificacion).toBe(4.5);
      expect(result.totalCalificadas).toBe(2);
      expect(result.reabiertas).toBe(2);
      expect(result.vencidas).toBe(1);
      expect(result.sinAsignar).toEqual({
        total: 2,
        masAntiguas: [
          {
            id: 'u1',
            description: 'Sin asignar antigua',
            priority: 'ALTA',
            dueAt: null,
            createdAt: new Date('2026-12-01T00:00:00.000Z'),
          },
        ],
      });
      expect(result.topCiudadanos).toEqual([
        { id: 'cit1', name: 'Ciu', lastname: 'Uno', count: 4 },
        { id: 'cit2', name: 'Ciu', lastname: 'Dos', count: 1 },
      ]);
      expect(result.porTipo).toEqual([
        { id: 't2', name: 'Luz', count: 5 },
        { id: 't1', name: 'Agua', count: 2 },
      ]);
      expect(result.porAgente).toEqual([
        {
          id: 'se1',
          name: 'Ana',
          lastname: 'Agente',
          asignadas: 4,
          resueltas: 2,
          vencidas: 1,
        },
        {
          id: 'se2',
          name: 'Beto',
          lastname: 'Agente',
          asignadas: 1,
          resueltas: 1,
          vencidas: 0,
        },
      ]);
      expect(result.serieUltimos14Dias).toHaveLength(14);
      expect(result.serieUltimos14Dias[0]).toEqual({
        date: '2026-12-18',
        count: 0,
      });
      expect(result.serieUltimos14Dias[12]).toEqual({
        date: '2026-12-30',
        count: 1,
      });
      expect(result.serieUltimos14Dias[13]).toEqual({
        date: '2026-12-31',
        count: 2,
      });
    });

    it('sin datos devuelve promedios null, listas vacías y serie en ceros', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
      prisma.complaint.count.mockResolvedValue(0);
      prisma.complaint.findMany.mockResolvedValue([]);
      prisma.complaint.groupBy.mockResolvedValue([]);

      const result = await service.analytics();

      expect(result.total).toBe(0);
      expect(result.promedioResolucionHoras).toBeNull();
      expect(result.promedioCalificacion).toBeNull();
      expect(result.totalCalificadas).toBe(0);
      expect(result.porTipo).toEqual([]);
      expect(result.porAgente).toEqual([]);
      expect(result.serieUltimos14Dias).toHaveLength(14);
      expect(result.serieUltimos14Dias.every((day) => day.count === 0)).toBe(
        true,
      );
    });
  });
});
