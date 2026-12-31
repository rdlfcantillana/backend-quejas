import { HttpStatus } from '@nestjs/common';
import { UsersService } from './users.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { USER_PUBLIC_SELECT } from './user.select';

function publicUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u1',
    name: 'Ana',
    lastname: 'Perez',
    ci: '12345678',
    email: 'ana@example.com',
    role: 'CIUDADANO',
    isActive: true,
    mustChangePassword: false,
    lastLoginAt: new Date('2026-12-30T10:00:00.000Z'),
    lockedUntil: null,
    deletedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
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

describe('UsersService v4', () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    refreshToken: {
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
  } as any;
  const audit = { log: jest.fn() };
  let service: UsersService;

  beforeEach(() => {
    jest.clearAllMocks();
    audit.log.mockResolvedValue(undefined);
    prisma.$transaction.mockImplementation((arg: any) =>
      typeof arg === 'function' ? arg(prisma) : Promise.all(arg),
    );
    service = new UsersService(prisma, audit as any);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('USER_PUBLIC_SELECT incluye lastLoginAt', () => {
    expect(USER_PUBLIC_SELECT).toHaveProperty('lastLoginAt', true);
    expect(USER_PUBLIC_SELECT).not.toHaveProperty('passwordHash');
  });

  it('exportCsv genera usuarios-YYYYMMDD.csv con BOM, encabezados, escapado y filtros de /users', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
    prisma.user.findMany.mockResolvedValue([
      publicUser(),
      publicUser({
        id: 'u2',
        name: 'Borrado, "X"',
        email: 'b@example.com',
        role: 'SE',
        isActive: false,
        lastLoginAt: null,
        deletedAt: new Date('2026-12-30T00:00:00.000Z'),
      }),
    ]);

    const result = await service.exportCsv({
      q: 'ana',
      role: 'CIUDADANO',
      isActive: true,
    });

    const args = prisma.user.findMany.mock.calls[0][0];
    expect(args.where).toMatchObject({
      role: 'CIUDADANO',
      isActive: true,
      deletedAt: null,
    });
    expect(args.select).toEqual(USER_PUBLIC_SELECT);
    expect(args.take).toBe(5000);

    expect(result.filename).toBe('usuarios-20261231.csv');
    expect(result.content.startsWith('\uFEFF')).toBe(true);
    const lines = result.content.slice(1).split('\n');
    expect(lines[0]).toBe(
      'id,nombre,apellido,ci,email,rol,activo,eliminado,ultimo_acceso,creado',
    );
    expect(lines[1]).toBe(
      'u1,Ana,Perez,12345678,ana@example.com,CIUDADANO,sí,no,2026-12-30T10:00:00.000Z,2026-01-01T00:00:00.000Z',
    );
    expect(lines[2]).toBe(
      'u2,"Borrado, ""X""",Perez,12345678,b@example.com,SE,no,sí,,2026-01-01T00:00:00.000Z',
    );
  });

  it('revokeSessions borra refresh tokens del usuario, audita y permite el propio', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', deletedAt: null });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 2 });

    await service.revokeSessions('u1', 'u1');

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(audit.log).toHaveBeenCalledWith({
      actorId: 'u1',
      action: 'user.revoke_sessions',
      entityType: 'User',
      entityId: 'u1',
    });
  });

  it('revokeSessions de usuario inexistente o eliminado responde 404', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expectAppError(
      service.revokeSessions('no-existe', 'adm1'),
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Usuario no encontrado',
    );
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();

    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'u2',
      deletedAt: new Date(),
    });
    await expectAppError(
      service.revokeSessions('u2', 'adm1'),
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Usuario no encontrado',
    );
  });

  it('forcePasswordChange sobre uno mismo responde 400', async () => {
    await expectAppError(
      service.forcePasswordChange('adm1', 'adm1'),
      HttpStatus.BAD_REQUEST,
      ErrorCode.VALIDATION_ERROR,
      'No puedes forzar el cambio de contraseña de tu propia cuenta',
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  it('forcePasswordChange marca mustChangePassword=true, revoca tokens, audita y valida existencia', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u2', deletedAt: null });
    prisma.user.update.mockResolvedValue({});
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

    await service.forcePasswordChange('u2', 'adm1');

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u2' },
      data: { mustChangePassword: true },
    });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u2' },
    });
    expect(audit.log).toHaveBeenCalledWith({
      actorId: 'adm1',
      action: 'user.force_password_change',
      entityType: 'User',
      entityId: 'u2',
    });

    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expectAppError(
      service.forcePasswordChange('u3', 'adm1'),
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Usuario no encontrado',
    );
  });
});
