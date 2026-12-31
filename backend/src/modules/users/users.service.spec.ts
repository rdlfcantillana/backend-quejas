import * as bcrypt from 'bcryptjs';
import { UsersService } from './users.service';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { USER_PUBLIC_SELECT } from './user.select';

function baseUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u1',
    name: 'Ana',
    lastname: 'Perez',
    ci: '12345678',
    email: 'ana@example.com',
    passwordHash: 'stored-hash',
    role: 'SUPPORT',
    isActive: true,
    failedLoginAttempts: 0,
    lockedUntil: null as Date | null,
    mustChangePassword: false,
    deletedAt: null as Date | null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function publicUser(overrides: Record<string, unknown> = {}) {
  const user = baseUser(overrides) as Record<string, unknown>;
  delete user.passwordHash;
  delete user.failedLoginAttempts;
  return user;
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

describe('UsersService', () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    complaint: {
      count: jest.fn(),
      groupBy: jest.fn(),
    },
    refreshToken: {
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
  } as any;

  const audit = {
    log: jest.fn(),
  };

  let service: UsersService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((arg: any) =>
      typeof arg === 'function' ? arg(prisma) : Promise.all(arg),
    );
    audit.log.mockResolvedValue(undefined);
    service = new UsersService(prisma, audit as unknown as AuditService);
  });

  it('create hashea la contraseña con 12 rondas y fuerza mustChangePassword=true', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockImplementation(({ data }: any) =>
      Promise.resolve({
        ...publicUser(),
        id: 'nuevo',
        name: data.name,
        lastname: data.lastname,
        ci: data.ci,
        email: data.email,
        role: data.role,
        isActive: data.isActive,
        mustChangePassword: data.mustChangePassword,
      }),
    );

    const result = await service.create(
      {
        name: 'Nuevo',
        lastname: 'Empleado',
        ci: ' 99110001 ',
        email: 'Nuevo.Empleado@Quejas.Local',
        password: 'Empleado123!',
        role: 'SUPPORT',
      },
      'admin-1',
    );

    const createData = prisma.user.create.mock.calls[0][0].data;
    expect(bcrypt.getRounds(createData.passwordHash)).toBe(12);
    expect(createData).toMatchObject({
      name: 'Nuevo',
      lastname: 'Empleado',
      ci: '99110001',
      email: 'nuevo.empleado@quejas.local',
      role: 'SUPPORT',
      mustChangePassword: true,
      isActive: true,
    });
    expect(await bcrypt.compare('Empleado123!', createData.passwordHash)).toBe(
      true,
    );
    expect(result).not.toHaveProperty('passwordHash');
    expect(result.mustChangePassword).toBe(true);
  });

  it('create con email o ci de cuenta soft-deleted responde 409 Esta cuenta está desactivada; contacta al administrador', async () => {
    prisma.user.findFirst.mockResolvedValue(
      baseUser({ deletedAt: new Date(), isActive: false }),
    );

    await expectAppError(
      service.create(
        {
          name: 'Nuevo',
          lastname: 'Empleado',
          ci: '99110001',
          email: 'nuevo@quejas.local',
          password: 'Empleado123!',
          role: 'SUPPORT',
        },
        'admin-1',
      ),
      409,
      ErrorCode.CONFLICT,
      'Esta cuenta está desactivada; contacta al administrador',
    );
  });

  it('create con email o ci activo responde 409', async () => {
    prisma.user.findFirst.mockResolvedValueOnce(
      baseUser({ email: 'nuevo@quejas.local', ci: '12345678' }),
    );

    await expectAppError(
      service.create(
        {
          name: 'Nuevo',
          lastname: 'Empleado',
          ci: '99110001',
          email: 'nuevo@quejas.local',
          password: 'Empleado123!',
          role: 'SUPPORT',
        },
        'admin-1',
      ),
      409,
      ErrorCode.CONFLICT,
      'Ya existe un usuario con ese email',
    );

    prisma.user.findFirst.mockResolvedValueOnce(
      baseUser({ email: 'otro@quejas.local', ci: '99110001' }),
    );

    await expectAppError(
      service.create(
        {
          name: 'Nuevo',
          lastname: 'Empleado',
          ci: '99110001',
          email: 'nuevo@quejas.local',
          password: 'Empleado123!',
          role: 'SUPPORT',
        },
        'admin-1',
      ),
      409,
      ErrorCode.CONFLICT,
      'Ya existe un usuario con esa cédula',
    );
  });

  it('update no permite cambiarse el rol a sí mismo (403 No puedes cambiar tu propio rol)', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ id: 'admin-1', role: 'ADMIN' }),
    );

    await expectAppError(
      service.update('admin-1', { role: 'SUPPORT' }, 'admin-1'),
      403,
      ErrorCode.FORBIDDEN,
      'No puedes cambiar tu propio rol',
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('update no permite desactivarse a sí mismo (403 No puedes desactivar tu propia cuenta)', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ id: 'admin-1', role: 'ADMIN' }),
    );

    await expectAppError(
      service.update('admin-1', { isActive: false }, 'admin-1'),
      403,
      ErrorCode.FORBIDDEN,
      'No puedes desactivar tu propia cuenta',
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('desactivar SE con quejas abiertas responde 409 USER_HAS_OPEN_COMPLAINTS con details.count', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ id: 'se-1', role: 'SE' }),
    );
    prisma.complaint.count.mockResolvedValue(3);

    await expectAppError(
      service.update('se-1', { isActive: false }, 'admin-1'),
      409,
      ErrorCode.USER_HAS_OPEN_COMPLAINTS,
      'Este agente tiene quejas abiertas asignadas. Reasígnalas antes de continuar.',
    );
    expect(prisma.complaint.count).toHaveBeenCalledWith({
      where: {
        assignedToId: 'se-1',
        status: { notIn: ['REALIZADO', 'ANULADA'] },
        deletedAt: null,
      },
    });
    try {
      await service.update('se-1', { isActive: false }, 'admin-1');
    } catch (error) {
      expect((error as AppException).details).toEqual({ count: 3 });
    }
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('desactivar SE cuyas únicas quejas fueron ANULADA no cuenta como abiertas y permite desactivar', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ id: 'se-1', role: 'SE' }),
    );
    prisma.complaint.count.mockResolvedValue(0);
    prisma.user.update.mockResolvedValue(
      publicUser({ id: 'se-1', role: 'SE', isActive: false }),
    );

    const result = await service.update('se-1', { isActive: false }, 'admin-1');

    expect(prisma.complaint.count).toHaveBeenCalledWith({
      where: {
        assignedToId: 'se-1',
        status: { notIn: ['REALIZADO', 'ANULADA'] },
        deletedAt: null,
      },
    });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'se-1' },
        data: expect.objectContaining({ isActive: false }),
      }),
    );
    expect(result.isActive).toBe(false);
  });

  it('desactivar SE con una queja PENDIENTE sigue respondiendo 409 USER_HAS_OPEN_COMPLAINTS', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ id: 'se-1', role: 'SE' }),
    );
    prisma.complaint.count.mockResolvedValue(1);

    await expectAppError(
      service.update('se-1', { isActive: false }, 'admin-1'),
      409,
      ErrorCode.USER_HAS_OPEN_COMPLAINTS,
      'Este agente tiene quejas abiertas asignadas. Reasígnalas antes de continuar.',
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('cambiar rol de SE con quejas abiertas responde 409 USER_HAS_OPEN_COMPLAINTS', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ id: 'se-1', role: 'SE' }),
    );
    prisma.complaint.count.mockResolvedValue(2);

    await expectAppError(
      service.update('se-1', { role: 'SUPPORT' }, 'admin-1'),
      409,
      ErrorCode.USER_HAS_OPEN_COMPLAINTS,
      'Este agente tiene quejas abiertas asignadas. Reasígnalas antes de continuar.',
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('remove de SE con quejas abiertas responde 409 USER_HAS_OPEN_COMPLAINTS', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ id: 'se-1', role: 'SE' }),
    );
    prisma.complaint.count.mockResolvedValue(1);

    await expectAppError(
      service.remove('se-1', 'admin-1'),
      409,
      ErrorCode.USER_HAS_OPEN_COMPLAINTS,
      'Este agente tiene quejas abiertas asignadas. Reasígnalas antes de continuar.',
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  it('remove no permite eliminarse a sí mismo (403 No puedes eliminar tu propia cuenta)', async () => {
    await expectAppError(
      service.remove('admin-1', 'admin-1'),
      403,
      ErrorCode.FORBIDDEN,
      'No puedes eliminar tu propia cuenta',
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('remove hace soft delete, desactiva la cuenta y revoca refresh tokens', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ id: 'u2', role: 'SUPPORT' }),
    );
    prisma.user.update.mockResolvedValue(
      publicUser({ id: 'u2', isActive: false, deletedAt: new Date() }),
    );
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 2 });

    await service.remove('u2', 'admin-1');

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u2' },
        data: expect.objectContaining({
          isActive: false,
          deletedAt: expect.any(Date),
        }),
      }),
    );
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u2' },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'admin-1',
        action: 'user.delete',
        entityType: 'User',
        entityId: 'u2',
      }),
    );
  });

  it('restore limpia deletedAt, activa, limpia lockedUntil y failedLoginAttempts', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({
        id: 'u2',
        deletedAt: new Date(),
        isActive: false,
        lockedUntil: new Date(),
        failedLoginAttempts: 5,
      }),
    );
    prisma.user.update.mockResolvedValue(
      publicUser({ id: 'u2', deletedAt: null, isActive: true }),
    );

    const restored = await service.restore('u2', 'admin-1');

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u2' },
        data: {
          deletedAt: null,
          isActive: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
    );
    expect(restored.isActive).toBe(true);
    expect(restored.deletedAt).toBeNull();
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'admin-1',
        action: 'user.restore',
        entityType: 'User',
        entityId: 'u2',
      }),
    );
  });

  it('findAll filtra por q, role e isActive y nunca selecciona passwordHash', async () => {
    prisma.user.findMany.mockResolvedValue([publicUser()]);
    prisma.user.count.mockResolvedValue(1);

    const result = await service.findAll({
      page: 2,
      limit: 10,
      q: 'ana_%',
      role: 'SE',
      isActive: true,
    });

    const args = prisma.user.findMany.mock.calls[0][0];
    expect(args.where).toMatchObject({
      role: 'SE',
      isActive: true,
      deletedAt: null,
    });
    expect(args.where.OR).toEqual([
      { name: { contains: 'ana\\_\\%' } },
      { lastname: { contains: 'ana\\_\\%' } },
      { email: { contains: 'ana\\_\\%' } },
      { ci: { contains: 'ana\\_\\%' } },
    ]);
    expect(USER_PUBLIC_SELECT).not.toHaveProperty('passwordHash');
    expect(args.select).toEqual(USER_PUBLIC_SELECT);
    expect(args.select).not.toHaveProperty('passwordHash');
    expect(result).toEqual({
      data: [expect.objectContaining({ id: 'u1' })],
      meta: { page: 2, limit: 10, total: 1, totalPages: 1 },
    });
  });

  it('findAll excluye soft-deleted por defecto y con deleted=true devuelve solo soft-deleted', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(0);

    await service.findAll({});
    expect(prisma.user.findMany.mock.calls[0][0].where.deletedAt).toBeNull();

    await service.findAll({ deleted: true });
    expect(prisma.user.findMany.mock.calls[1][0].where.deletedAt).toEqual({
      not: null,
    });
  });

  it('findOne inexistente responde 404 Usuario no encontrado', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expectAppError(
      service.findOne('no-existe'),
      404,
      ErrorCode.NOT_FOUND,
      'Usuario no encontrado',
    );
  });

  it('getSeWorkload devuelve solo SE activos con counts por estado y total', async () => {
    prisma.user.findMany.mockResolvedValue([
      { id: 'se-2', name: 'Zoe', lastname: 'Zeta', email: 'zoe@q.local' },
      { id: 'se-1', name: 'Ana', lastname: 'Alfa', email: 'ana@q.local' },
    ]);
    prisma.complaint.groupBy.mockResolvedValue([
      {
        assignedToId: 'se-1',
        status: 'PENDIENTE',
        _count: { _all: 2 },
      },
      {
        assignedToId: 'se-1',
        status: 'REALIZADO',
        _count: { _all: 1 },
      },
      {
        assignedToId: 'se-2',
        status: 'EN_PROCESO',
        _count: { _all: 1 },
      },
    ]);

    const result = await service.getSeWorkload();

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { role: 'SE', isActive: true, deletedAt: null },
      }),
    );
    expect(prisma.complaint.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['assignedToId', 'status'],
        where: { assignedToId: { in: ['se-2', 'se-1'] }, deletedAt: null },
      }),
    );
    expect(result).toEqual([
      {
        id: 'se-1',
        name: 'Ana',
        lastname: 'Alfa',
        email: 'ana@q.local',
        counts: { PENDIENTE: 2, EN_PROCESO: 0, REALIZADO: 1 },
        total: 3,
      },
      {
        id: 'se-2',
        name: 'Zoe',
        lastname: 'Zeta',
        email: 'zoe@q.local',
        counts: { PENDIENTE: 0, EN_PROCESO: 1, REALIZADO: 0 },
        total: 1,
      },
    ]);
  });
});
