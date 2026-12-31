import { HttpStatus } from '@nestjs/common';
import { ComplaintsService } from './complaints.service';
import { ComplaintsResponsesService } from './complaints-responses.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { escapeLike } from '../../common/utils/like.util';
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

function complaintRow(overrides: Record<string, unknown> = {}) {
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
    ...overrides,
  };
}

function detailRow(overrides: Record<string, unknown> = {}) {
  return {
    ...complaintRow(),
    createdById: 'cit1',
    assignedToId: null,
    responses: [],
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

describe('ComplaintsService', () => {
  const prisma = {
    complaintType: {
      findFirst: jest.fn(),
    },
    complaint: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
    },
    complaintResponse: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
    },
  } as any;

  let service: ComplaintsService;

  const notifications = { create: jest.fn() } as any;
  const audit = { log: jest.fn() } as any;
  const realtime = {
    emitToStaff: jest.fn(),
    emitToUser: jest.fn(),
    emitToUsers: jest.fn(),
  } as any;
  const responsesService = new ComplaintsResponsesService(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.user.findMany.mockResolvedValue([]);
    service = new ComplaintsService(
      prisma,
      notifications,
      audit,
      responsesService,
      realtime,
    );
  });

  it('create valida que el tipo exista y esté activo (400 El tipo de queja no existe o está inactivo)', async () => {
    prisma.complaintType.findFirst.mockResolvedValue(null);

    await expectAppError(
      service.create('cit1', {
        description: 'Descripcion valida de queja',
        typeId: '11111111-1111-4111-8111-111111111111',
      }),
      HttpStatus.BAD_REQUEST,
      ErrorCode.VALIDATION_ERROR,
      'El tipo de queja no existe o está inactivo',
    );
    expect(prisma.complaintType.findFirst).toHaveBeenCalledWith({
      where: {
        id: '11111111-1111-4111-8111-111111111111',
        active: true,
      },
    });
    expect(prisma.complaint.create).not.toHaveBeenCalled();
  });

  it('create nace PENDIENTE con los campos exactos', async () => {
    prisma.complaintType.findFirst.mockResolvedValue({
      id: 't1',
      name: 'Agua',
      active: true,
    });
    prisma.complaint.create.mockImplementation(({ data }: any) =>
      Promise.resolve(
        complaintRow({
          description: data.description,
          status: data.status,
          locationLat: data.locationLat ?? null,
          locationLon: data.locationLon ?? null,
        }),
      ),
    );

    const description = '  Texto con % y emoji 😀  ';
    const result = await service.create('cit1', {
      description,
      typeId: 't1',
      locationLat: 10.5,
      locationLon: -66.9,
    });

    const args = prisma.complaint.create.mock.calls[0][0];
    expect(args.data).toMatchObject({
      description,
      typeId: 't1',
      createdById: 'cit1',
      status: 'PENDIENTE',
      locationLat: 10.5,
      locationLon: -66.9,
    });
    expect(args.data).not.toHaveProperty('deletedAt');
    expect(args.data).not.toHaveProperty('assignedToId');
    expect(result.status).toBe('PENDIENTE');
    expect(result.type).toEqual({ id: 't1', name: 'Agua' });
    expect(realtime.emitToStaff).toHaveBeenCalledWith('complaint.created', {
      complaint: result,
    });
    expect(realtime.emitToUser).not.toHaveBeenCalled();
    expect(realtime.emitToUsers).not.toHaveBeenCalled();
  });

  it('findMine filtra createdById, deletedAt null y ordena createdAt desc', async () => {
    prisma.complaint.findMany.mockResolvedValue([complaintRow()]);
    prisma.complaint.count.mockResolvedValue(1);

    const result = await service.findMine('cit1', { page: 2, limit: 5 });

    const args = prisma.complaint.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ createdById: 'cit1', deletedAt: null });
    expect(args.orderBy).toEqual({ createdAt: 'desc' });
    expect(args.skip).toBe(5);
    expect(args.take).toBe(5);
    expect(args.select).not.toHaveProperty('passwordHash');
    expect(result.meta).toEqual({
      page: 2,
      limit: 5,
      total: 1,
      totalPages: 1,
    });
    expect(result.data[0]).toMatchObject({
      id: 'c1',
      status: 'PENDIENTE',
      type: { id: 't1', name: 'Agua' },
    });
  });

  it('findMyResponses filtra por quejas propias y devuelve complaint.type y createdBy.name', async () => {
    prisma.complaintResponse.findMany.mockResolvedValue([
      {
        id: 'r1',
        response: 'Hola, ya lo revisamos',
        createdAt: new Date('2026-12-02T10:00:00.000Z'),
        createdBy: { id: 'u2', name: 'Ana', lastname: 'Agente' },
        complaint: {
          id: 'c1',
          description: 'Descripcion valida de queja',
          status: 'EN_PROCESO',
          type: { id: 't1', name: 'Agua' },
        },
      },
    ]);
    prisma.complaintResponse.count.mockResolvedValue(1);

    const result = await service.findMyResponses('cit1', {
      page: 1,
      limit: 20,
    });

    const args = prisma.complaintResponse.findMany.mock.calls[0][0];
    expect(args.where).toEqual({
      complaint: { createdById: 'cit1', deletedAt: null },
    });
    expect(args.orderBy).toEqual({ createdAt: 'desc' });
    expect(result.data[0]).toEqual({
      id: 'r1',
      response: 'Hola, ya lo revisamos',
      createdAt: new Date('2026-12-02T10:00:00.000Z'),
      createdBy: { id: 'u2', name: 'Ana', lastname: 'Agente' },
      complaint: {
        id: 'c1',
        description: 'Descripcion valida de queja',
        status: 'EN_PROCESO',
        type: { id: 't1', name: 'Agua' },
      },
    });
  });

  it('findAll incluye responsesCount (_count.responses) y filtra status, typeId, assignedToId, q con escapeLike, from y to', async () => {
    prisma.complaint.findMany.mockResolvedValue([
      complaintRow({ _count: { responses: 3 } }),
    ]);
    prisma.complaint.count.mockResolvedValue(1);

    const from = '2026-01-01T00:00:00.000Z';
    const to = '2026-01-31T23:59:59.999Z';
    const result = await service.findAll({
      status: 'PENDIENTE',
      typeId: 't1',
      assignedToId: 'se1',
      q: '50%_a',
      from,
      to,
      sort: 'updatedAt',
      order: 'asc',
      page: 1,
      limit: 20,
    });

    const args = prisma.complaint.findMany.mock.calls[0][0];
    expect(args.where).toEqual({
      deletedAt: null,
      status: 'PENDIENTE',
      typeId: 't1',
      assignedToId: 'se1',
      description: { contains: escapeLike('50%_a') },
      createdAt: { gte: new Date(from), lte: new Date(to) },
    });
    expect(args.orderBy).toEqual([{ updatedAt: 'asc' }, { id: 'asc' }]);
    expect(args.select._count).toEqual({ select: { responses: true } });
    expect(result.data[0].responsesCount).toBe(3);
  });

  it('findAll aplica escapeLike a q para que % y _ sean literales', async () => {
    prisma.complaint.findMany.mockResolvedValue([]);
    prisma.complaint.count.mockResolvedValue(0);

    await service.findAll({ q: '50%_a' });

    const args = prisma.complaint.findMany.mock.calls[0][0];
    expect(args.where.description).toEqual({
      contains: escapeLike('50%_a'),
    });
    expect(args.where.description.contains).toBe('50\\%\\_a');
  });

  it('findAll rechaza from mayor que to con 400 El rango de fechas no es válido', async () => {
    await expectAppError(
      service.findAll({
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-01-01T00:00:00.000Z',
      }),
      HttpStatus.BAD_REQUEST,
      ErrorCode.VALIDATION_ERROR,
      'El rango de fechas no es válido',
    );
    expect(prisma.complaint.findMany).not.toHaveBeenCalled();
  });

  it('findAssigned filtra assignedToId igual al usuario autenticado', async () => {
    prisma.complaint.findMany.mockResolvedValue([complaintRow()]);
    prisma.complaint.count.mockResolvedValue(1);

    const result = await service.findAssigned('se1', {
      status: 'EN_PROCESO',
      q: 'agua',
      page: 1,
      limit: 20,
    });

    const args = prisma.complaint.findMany.mock.calls[0][0];
    expect(args.where).toEqual({
      assignedToId: 'se1',
      deletedAt: null,
      status: 'EN_PROCESO',
      description: { contains: escapeLike('agua') },
    });
    expect(args.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(result.meta.total).toBe(1);
  });

  it('getStats cuenta total, porEstado, sinAsignar y ultimas7Dias', async () => {
    prisma.complaint.count
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(5);

    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    try {
      const result = await service.getStats(user({ role: 'ADMIN' }));

      expect(result).toEqual({
        total: 10,
        porEstado: { PENDIENTE: 4, EN_PROCESO: 3, REALIZADO: 3, ANULADA: 1 },
        sinAsignar: 2,
        ultimas7Dias: 5,
      });
      expect(prisma.complaint.count).toHaveBeenCalledWith({
        where: { deletedAt: null },
      });
      expect(prisma.complaint.count).toHaveBeenCalledWith({
        where: { deletedAt: null, status: 'PENDIENTE' },
      });
      expect(prisma.complaint.count).toHaveBeenCalledWith({
        where: { deletedAt: null, status: 'EN_PROCESO' },
      });
      expect(prisma.complaint.count).toHaveBeenCalledWith({
        where: { deletedAt: null, status: 'REALIZADO' },
      });
      expect(prisma.complaint.count).toHaveBeenCalledWith({
        where: { deletedAt: null, status: 'ANULADA' },
      });
      expect(prisma.complaint.count).toHaveBeenCalledWith({
        where: {
          deletedAt: null,
          assignedToId: null,
          status: { not: 'ANULADA' },
        },
      });
      expect(prisma.complaint.count).toHaveBeenCalledWith({
        where: {
          deletedAt: null,
          createdAt: {
            gte: new Date(1_800_000_000_000 - 7 * 24 * 60 * 60 * 1000),
          },
        },
      });
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('getStats para SE solo cuenta sus quejas asignadas', async () => {
    prisma.complaint.count.mockResolvedValue(0);

    await service.getStats(user({ id: 'se1', role: 'SE' }));

    const calls = prisma.complaint.count.mock.calls.map(
      ([arg]: any[]) => arg.where,
    );
    const scoped = calls.filter((where: any) => where.assignedToId === 'se1');
    expect(scoped.length).toBeGreaterThanOrEqual(5);
    for (const where of scoped) {
      expect(where.deletedAt).toBeNull();
    }
    expect(calls).toContainEqual({
      deletedAt: null,
      assignedToId: null,
      status: { not: 'ANULADA' },
    });
  });

  it('findOne ciudadano ajeno responde 404 Queja no encontrada', async () => {
    prisma.complaint.findFirst.mockResolvedValue(
      detailRow({ createdById: 'otro', assignedToId: 'se1' }),
    );

    await expectAppError(
      service.findOne('c1', user({ id: 'cit1', role: 'CIUDADANO' })),
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Queja no encontrada',
    );
  });

  it('findOne SE no asignado responde 404 Queja no encontrada', async () => {
    prisma.complaint.findFirst.mockResolvedValue(
      detailRow({ createdById: 'cit1', assignedToId: 'otro-se' }),
    );

    await expectAppError(
      service.findOne('c1', user({ id: 'se1', role: 'SE' })),
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Queja no encontrada',
    );
  });

  it('findOne ADMIN y SUPPORT ven cualquier queja con detail completo (type, createdBy, assignedTo, responses)', async () => {
    const row = detailRow({
      createdById: 'otro',
      assignedToId: 'se1',
      assignedTo: { id: 'se1', name: 'Agente', lastname: 'SE' },
      responses: [
        {
          id: 'r1',
          response: 'Respuesta',
          createdAt: new Date('2026-12-02T10:00:00.000Z'),
          createdBy: { id: 'se1', name: 'Agente', lastname: 'SE' },
        },
      ],
    });
    prisma.complaint.findFirst.mockResolvedValue(row);

    for (const role of ['ADMIN', 'SUPPORT'] as const) {
      const result = await service.findOne(
        'c1',
        user({ id: `${role.toLowerCase()}1`, role }),
      );

      expect(result).toMatchObject({
        id: 'c1',
        type: { id: 't1', name: 'Agua' },
        createdBy: { id: 'cit1', name: 'Ciu', lastname: 'Dano' },
        assignedTo: { id: 'se1', name: 'Agente', lastname: 'SE' },
        responses: [
          {
            id: 'r1',
            response: 'Respuesta',
            createdBy: { id: 'se1', name: 'Agente', lastname: 'SE' },
          },
        ],
      });
    }
    const args = prisma.complaint.findFirst.mock.calls[0][0];
    expect(args.where).toEqual({ id: 'c1', deletedAt: null });
    expect(args.select.responses.orderBy).toEqual({ createdAt: 'asc' });
    expect(args.select).not.toHaveProperty('passwordHash');
  });

  it('findOne de queja soft-deleted responde 404', async () => {
    prisma.complaint.findFirst.mockResolvedValue(null);

    await expectAppError(
      service.findOne('c1', user({ role: 'ADMIN' })),
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Queja no encontrada',
    );
    expect(prisma.complaint.findFirst.mock.calls[0][0].where).toEqual({
      id: 'c1',
      deletedAt: null,
    });
  });

  it('nunca devuelve passwordHash ni campos planos type_id/typeId en listas', async () => {
    prisma.complaint.findMany.mockResolvedValue([
      {
        ...complaintRow({
          createdBy: {
            id: 'cit1',
            name: 'Ciu',
            lastname: 'Dano',
            passwordHash: 'hash-secreto',
          },
        }),
        typeId: 't1',
        type_id: 't1',
        createdById: 'cit1',
        assignedToId: null,
        passwordHash: 'hash-secreto',
      },
    ]);
    prisma.complaint.count.mockResolvedValue(1);

    const result = await service.findMine('cit1', {});

    const item = result.data[0] as unknown as Record<string, unknown>;
    expect(item).not.toHaveProperty('passwordHash');
    expect(item).not.toHaveProperty('typeId');
    expect(item).not.toHaveProperty('type_id');
    expect(item).not.toHaveProperty('createdById');
    expect(item).not.toHaveProperty('assignedToId');
    expect(item.createdBy).toEqual({
      id: 'cit1',
      name: 'Ciu',
      lastname: 'Dano',
    });
    expect(item.type).toEqual({ id: 't1', name: 'Agua' });
    const args = prisma.complaint.findMany.mock.calls[0][0];
    expect(args.select.createdBy.select).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(result)).not.toContain('passwordHash');
  });
});
