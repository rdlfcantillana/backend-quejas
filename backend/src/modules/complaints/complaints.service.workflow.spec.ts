import { HttpStatus } from '@nestjs/common';
import { ComplaintsService } from './complaints.service';
import { ComplaintsResponsesService } from './complaints-responses.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';

function user(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'u1',
    email: 'u1@quejas.local',
    name: 'Usuario',
    lastname: 'Prueba',
    role: 'ADMIN',
    mustChangePassword: false,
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
    ...overrides,
  };
}

function detailRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    description: 'Descripcion valida de queja',
    status: 'PENDIENTE',
    type: { id: 't1', name: 'Agua' },
    createdBy: { id: 'cit1', name: 'Ciu', lastname: 'Dano' },
    assignedTo: { id: 'se1', name: 'Agente', lastname: 'SE' },
    locationLat: null,
    locationLon: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T11:00:00.000Z'),
    createdById: 'cit1',
    assignedToId: 'se1',
    responses: [],
    ...overrides,
  };
}

function seTarget(overrides: Record<string, unknown> = {}) {
  return {
    id: 'se2',
    name: 'Ana',
    lastname: 'Agente',
    email: 'ana@quejas.local',
    role: 'SE',
    isActive: true,
    deletedAt: null,
    ...overrides,
  };
}

const RESPONSE_DATE = new Date('2026-12-02T10:00:00.000Z');

function responseRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'r1',
    response: 'Respuesta del agente',
    createdAt: RESPONSE_DATE,
    createdBy: { id: 'se1', name: 'Agente', lastname: 'SE' },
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

describe('ComplaintsService workflow', () => {
  const prisma = {
    complaint: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    complaintResponse: {
      create: jest.fn(),
    },
  } as any;
  const notifications = { create: jest.fn() } as any;
  const audit = { log: jest.fn() } as any;
  const realtime = {
    emitToStaff: jest.fn(),
    emitToUser: jest.fn(),
    emitToUsers: jest.fn(),
  } as any;

  let responsesService: ComplaintsResponsesService;
  let service: ComplaintsService;

  beforeEach(() => {
    jest.clearAllMocks();
    responsesService = new ComplaintsResponsesService(prisma);
    service = new ComplaintsService(
      prisma,
      notifications,
      audit,
      responsesService,
      realtime,
    );
    notifications.create.mockResolvedValue(undefined);
    audit.log.mockResolvedValue(undefined);
    prisma.complaint.update.mockResolvedValue({});
  });

  describe('transition rules', () => {
    it('SE asignado puede PENDIENTE -> EN_PROCESO', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'PENDIENTE' }))
        .mockResolvedValueOnce(
          detailRow({ status: 'EN_PROCESO', assignedToId: 'se1' }),
        );

      const result = await service.changeStatus(
        'c1',
        { status: 'EN_PROCESO' },
        actor,
      );

      expect(result.status).toBe('EN_PROCESO');
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { status: 'EN_PROCESO' },
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'cit1',
        complaintId: 'c1',
        message: 'Tu queja cambió a estado En proceso.',
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'se1',
        action: 'complaint.status',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { from: 'PENDIENTE', to: 'EN_PROCESO' },
      });
    });

    it('SE asignado puede EN_PROCESO -> REALIZADO', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'EN_PROCESO' }))
        .mockResolvedValueOnce(detailRow({ status: 'REALIZADO' }));

      const result = await service.changeStatus(
        'c1',
        { status: 'REALIZADO' },
        actor,
      );

      expect(result.status).toBe('REALIZADO');
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { status: 'REALIZADO', resolvedAt: expect.any(Date) },
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'cit1',
        complaintId: 'c1',
        message: 'Tu queja cambió a estado Realizado.',
      });
    });

    it('SE no puede PENDIENTE -> REALIZADO ni EN_PROCESO -> PENDIENTE (403 No puedes realizar esa transición de estado)', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      const cases: Array<{
        from: 'PENDIENTE' | 'EN_PROCESO';
        to: 'REALIZADO' | 'PENDIENTE';
      }> = [
        { from: 'PENDIENTE', to: 'REALIZADO' },
        { from: 'EN_PROCESO', to: 'PENDIENTE' },
      ];

      for (const item of cases) {
        jest.clearAllMocks();
        prisma.complaint.update.mockResolvedValue({});
        notifications.create.mockResolvedValue(undefined);
        audit.log.mockResolvedValue(undefined);
        prisma.complaint.findFirst.mockResolvedValueOnce(
          loadRow({ status: item.from }),
        );

        await expectAppError(
          service.changeStatus('c1', { status: item.to }, actor),
          HttpStatus.FORBIDDEN,
          ErrorCode.FORBIDDEN,
          'No puedes realizar esa transición de estado',
        );
        expect(prisma.complaint.update).not.toHaveBeenCalled();
      }
    });

    it('ADMIN y SUPPORT llamando changeStatus directo en el servicio reciben 403', async () => {
      const roles: Array<'ADMIN' | 'SUPPORT'> = ['ADMIN', 'SUPPORT'];

      for (const role of roles) {
        jest.clearAllMocks();
        prisma.complaint.update.mockResolvedValue({});
        notifications.create.mockResolvedValue(undefined);
        audit.log.mockResolvedValue(undefined);
        const actor = user({ id: `${role.toLowerCase()}1`, role });

        await expectAppError(
          service.changeStatus('c1', { status: 'EN_PROCESO' }, actor),
          HttpStatus.FORBIDDEN,
          ErrorCode.FORBIDDEN,
          'Solo el agente asignado puede actualizar el estado de la queja',
        );
        expect(prisma.complaint.findFirst).not.toHaveBeenCalled();
        expect(prisma.complaint.update).not.toHaveBeenCalled();
        expect(notifications.create).not.toHaveBeenCalled();
        expect(audit.log).not.toHaveBeenCalled();
      }
    });

    it('SE no asignado a la queja recibe 404', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ assignedToId: 'se-otro' }),
      );

      await expectAppError(
        service.changeStatus('c1', { status: 'EN_PROCESO' }, actor),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('SE asignado no puede volver de REALIZADO a EN_PROCESO (403)', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'REALIZADO' }),
      );

      await expectAppError(
        service.changeStatus('c1', { status: 'EN_PROCESO' }, actor),
        HttpStatus.FORBIDDEN,
        ErrorCode.FORBIDDEN,
        'No puedes realizar esa transición de estado',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('cambiar al mismo estado responde 409 La queja ya se encuentra en ese estado', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'EN_PROCESO' }),
      );

      await expectAppError(
        service.changeStatus('c1', { status: 'EN_PROCESO' }, actor),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'La queja ya se encuentra en ese estado',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('cambio de estado notifica al ciudadano con el mensaje de estado y registra audit complaint.status', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'EN_PROCESO' }))
        .mockResolvedValueOnce(detailRow({ status: 'REALIZADO' }));

      await service.changeStatus('c1', { status: 'REALIZADO' }, actor);

      expect(notifications.create).toHaveBeenCalledTimes(1);
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'cit1',
        complaintId: 'c1',
        message: 'Tu queja cambió a estado Realizado.',
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'se1',
        action: 'complaint.status',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { from: 'EN_PROCESO', to: 'REALIZADO' },
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        status: 'REALIZADO',
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', 'se1'],
        'complaint.updated',
        { complaintId: 'c1', status: 'REALIZADO' },
      );
    });
  });

  describe('assignment', () => {
    it('assign valida que el destino sea usuario SE activo y no eliminado (400 El usuario asignado debe ser un agente SE activo)', async () => {
      const actor = user({ id: 'support1', role: 'SUPPORT' });
      const invalidTargets = [
        null,
        seTarget({ role: 'CIUDADANO' }),
        seTarget({ isActive: false }),
        seTarget({ deletedAt: new Date('2026-12-01T00:00:00.000Z') }),
      ];

      for (const target of invalidTargets) {
        jest.clearAllMocks();
        prisma.complaint.update.mockResolvedValue({});
        notifications.create.mockResolvedValue(undefined);
        audit.log.mockResolvedValue(undefined);
        prisma.complaint.findFirst.mockResolvedValueOnce(
          loadRow({ assignedToId: null }),
        );
        prisma.user.findUnique.mockResolvedValueOnce(target);

        await expectAppError(
          service.assign('c1', { assignedToId: 'se2' }, actor),
          HttpStatus.BAD_REQUEST,
          ErrorCode.VALIDATION_ERROR,
          'El usuario asignado debe ser un agente SE activo',
        );
        expect(prisma.complaint.update).not.toHaveBeenCalled();
      }
    });

    it('assign de queja inexistente o eliminada responde 404 Queja no encontrada', async () => {
      const actor = user({ id: 'support1', role: 'SUPPORT' });
      prisma.complaint.findFirst.mockResolvedValueOnce(null);

      await expectAppError(
        service.assign('c1', { assignedToId: 'se2' }, actor),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('assign a la misma persona ya asignada responde 409', async () => {
      const actor = user({ id: 'support1', role: 'SUPPORT' });
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ assignedToId: 'se2' }),
      );
      prisma.user.findUnique.mockResolvedValueOnce(seTarget({ id: 'se2' }));

      await expectAppError(
        service.assign('c1', { assignedToId: 'se2' }, actor),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'La queja ya está asignada a ese agente',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('assign de queja REALIZADO responde 409 No se puede reasignar una queja finalizada', async () => {
      const actor = user({ id: 'support1', role: 'SUPPORT' });
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'REALIZADO', assignedToId: 'se1' }),
      );
      prisma.user.findUnique.mockResolvedValueOnce(seTarget({ id: 'se2' }));

      await expectAppError(
        service.assign('c1', { assignedToId: 'se2' }, actor),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'No se puede reasignar una queja finalizada',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('assign notifica al SE (assignedToSe) y audita complaint.assign con assignedToId en details', async () => {
      const actor = user({ id: 'support1', role: 'SUPPORT' });
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ assignedToId: null }))
        .mockResolvedValueOnce(
          detailRow({
            assignedToId: 'se2',
            assignedTo: { id: 'se2', name: 'Ana', lastname: 'Agente' },
          }),
        );
      prisma.user.findUnique.mockResolvedValueOnce(seTarget({ id: 'se2' }));

      const result = await service.assign('c1', { assignedToId: 'se2' }, actor);

      expect(result.assignedTo).toEqual({
        id: 'se2',
        name: 'Ana',
        lastname: 'Agente',
      });
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { assignedToId: 'se2' },
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'se2',
        complaintId: 'c1',
        message: 'Se te asignó una nueva queja.',
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'support1',
        action: 'complaint.assign',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { assignedToId: 'se2' },
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        assignedToId: 'se2',
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', null, 'se2'],
        'complaint.updated',
        { complaintId: 'c1', assignedToId: 'se2' },
      );
    });

    it('unassign solo permite PENDIENTE o EN_PROCESO (409 Solo se puede desasignar una queja pendiente o en proceso)', async () => {
      const actor = user({ id: 'support1', role: 'SUPPORT' });
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'REALIZADO', assignedToId: 'se1' }),
      );

      await expectAppError(
        service.unassign('c1', actor),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'Solo se puede desasignar una queja pendiente o en proceso',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('unassign sin asignado responde 409 La queja no está asignada', async () => {
      const actor = user({ id: 'support1', role: 'SUPPORT' });
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'PENDIENTE', assignedToId: null }),
      );

      await expectAppError(
        service.unassign('c1', actor),
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'La queja no está asignada',
      );
      expect(prisma.complaint.update).not.toHaveBeenCalled();
    });

    it('unassign notifica al SE previo (unassignedFromSe) y audita complaint.unassign', async () => {
      const actor = user({ id: 'support1', role: 'SUPPORT' });
      prisma.complaint.findFirst
        .mockResolvedValueOnce(
          loadRow({ status: 'EN_PROCESO', assignedToId: 'se1' }),
        )
        .mockResolvedValueOnce(
          detailRow({ assignedToId: null, assignedTo: null }),
        );

      const result = await service.unassign('c1', actor);

      expect(result.assignedTo).toBeNull();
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
        actorId: 'support1',
        action: 'complaint.unassign',
        entityType: 'Complaint',
        entityId: 'c1',
      });
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        assignedToId: null,
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', 'se1'],
        'complaint.updated',
        { complaintId: 'c1', assignedToId: null },
      );
    });
  });

  describe('responses', () => {
    beforeEach(() => {
      prisma.complaintResponse.create.mockImplementation(({ data }: any) =>
        Promise.resolve(
          responseRow({
            response: data.response,
            createdBy: {
              id: data.createdById,
              name: 'Agente',
              lastname: 'SE',
            },
          }),
        ),
      );
    });

    it('SE asignado agrega respuesta y la queja PENDIENTE pasa a EN_PROCESO', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'PENDIENTE' }))
        .mockResolvedValueOnce(
          detailRow({
            status: 'EN_PROCESO',
            responses: [responseRow()],
          }),
        );

      const result = await service.addResponse(
        'c1',
        { response: 'Respuesta del agente' },
        actor,
      );

      expect(prisma.complaintResponse.create).toHaveBeenCalledWith({
        data: {
          complaintId: 'c1',
          response: 'Respuesta del agente',
          createdById: 'se1',
        },
        select: {
          id: true,
          response: true,
          createdAt: true,
          createdBy: { select: { id: true, name: true, lastname: true } },
        },
      });
      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { status: 'EN_PROCESO' },
      });
      expect(result.status).toBe('EN_PROCESO');
    });

    it('SE asignado agrega respuesta en queja REALIZADO sin cambiar estado', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst
        .mockResolvedValueOnce(
          loadRow({ status: 'REALIZADO', assignedToId: 'se1' }),
        )
        .mockResolvedValueOnce(
          detailRow({
            status: 'REALIZADO',
            assignedToId: 'se1',
            responses: [responseRow()],
          }),
        );

      const result = await service.addResponse(
        'c1',
        { response: 'Respuesta del agente' },
        actor,
      );

      expect(prisma.complaintResponse.create).toHaveBeenCalledTimes(1);
      expect(prisma.complaint.update).not.toHaveBeenCalled();
      expect(result.status).toBe('REALIZADO');
    });

    it('ADMIN y SUPPORT llamando addResponse directo en el servicio reciben 403', async () => {
      const roles: Array<'ADMIN' | 'SUPPORT'> = ['ADMIN', 'SUPPORT'];

      for (const role of roles) {
        jest.clearAllMocks();
        prisma.complaint.update.mockResolvedValue({});
        notifications.create.mockResolvedValue(undefined);
        audit.log.mockResolvedValue(undefined);
        const actor = user({ id: `${role.toLowerCase()}1`, role });

        await expectAppError(
          service.addResponse('c1', { response: 'Intento' }, actor),
          HttpStatus.FORBIDDEN,
          ErrorCode.FORBIDDEN,
          'Solo el agente asignado puede responder la queja',
        );
        expect(prisma.complaint.findFirst).not.toHaveBeenCalled();
        expect(prisma.complaintResponse.create).not.toHaveBeenCalled();
        expect(prisma.complaint.update).not.toHaveBeenCalled();
        expect(notifications.create).not.toHaveBeenCalled();
        expect(audit.log).not.toHaveBeenCalled();
      }
    });

    it('respuesta a queja no asignada por SE responde 404', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ assignedToId: null }),
      );

      await expectAppError(
        service.addResponse('c1', { response: 'Intento' }, actor),
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Queja no encontrada',
      );
      expect(prisma.complaintResponse.create).not.toHaveBeenCalled();
    });

    it('respuesta notifica al ciudadano (responseAdded) y audita complaint.response', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'EN_PROCESO' }))
        .mockResolvedValueOnce(
          detailRow({ status: 'EN_PROCESO', responses: [responseRow()] }),
        );

      await service.addResponse(
        'c1',
        { response: 'Respuesta del agente' },
        actor,
      );

      expect(notifications.create).toHaveBeenCalledWith({
        userId: 'cit1',
        complaintId: 'c1',
        message: 'Se agregó una respuesta a tu queja.',
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'se1',
        action: 'complaint.response',
        entityType: 'Complaint',
        entityId: 'c1',
        details: { responseId: 'r1' },
      });
      const responsePayload = {
        complaintId: 'c1',
        response: {
          id: 'r1',
          response: 'Respuesta del agente',
          createdAt: RESPONSE_DATE,
          createdBy: { id: 'se1', name: 'Agente', lastname: 'SE' },
        },
      };
      expect(realtime.emitToStaff).toHaveBeenCalledWith(
        'complaint.response.created',
        responsePayload,
      );
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', 'se1'],
        'complaint.response.created',
        responsePayload,
      );
    });

    it('addResponse devuelve el detalle con la nueva respuesta y createdBy', async () => {
      const actor = user({ id: 'se1', role: 'SE' });
      prisma.complaint.findFirst
        .mockResolvedValueOnce(loadRow({ status: 'EN_PROCESO' }))
        .mockResolvedValueOnce(
          detailRow({ status: 'EN_PROCESO', responses: [responseRow()] }),
        );

      const result = await service.addResponse(
        'c1',
        { response: 'Respuesta del agente' },
        actor,
      );

      expect(result.responses).toEqual([
        {
          id: 'r1',
          response: 'Respuesta del agente',
          createdAt: RESPONSE_DATE,
          createdBy: { id: 'se1', name: 'Agente', lastname: 'SE' },
        },
      ]);
    });
  });

  describe('delete', () => {
    it('remove hace soft delete (deletedAt) y audita complaint.delete', async () => {
      const actor = user({ id: 'admin1', role: 'ADMIN' });
      prisma.complaint.findFirst.mockResolvedValueOnce(
        loadRow({ status: 'PENDIENTE' }),
      );

      await service.remove('c1', actor);

      expect(prisma.complaint.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { deletedAt: expect.any(Date) },
      });
      expect(audit.log).toHaveBeenCalledWith({
        actorId: 'admin1',
        action: 'complaint.delete',
        entityType: 'Complaint',
        entityId: 'c1',
      });
      expect(notifications.create).not.toHaveBeenCalled();
      expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.updated', {
        complaintId: 'c1',
        deleted: true,
      });
      expect(realtime.emitToUsers).toHaveBeenCalledWith(
        ['cit1', 'se1'],
        'complaint.updated',
        { complaintId: 'c1', deleted: true },
      );
    });
  });
});
