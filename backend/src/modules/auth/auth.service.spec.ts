process.env.PASSWORD_RESET_SECRET = 'secreto-de-prueba-para-reset-0123456789';

import * as bcrypt from 'bcryptjs';
import {
  AuthService,
  DUMMY_PASSWORD_HASH,
  LOCK_MS,
  REFRESH_TTL_MS,
} from './auth.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { hashToken } from '../../common/utils/token.util';
import {
  INVALID_CODE_MESSAGE,
  INVALID_TOKEN_MESSAGE,
  RESET_CODE_MAX_ATTEMPTS,
  RESET_CODE_TTL_MS,
  RESET_TOKEN_TTL_MS,
  hashResetCode,
  hashResetToken,
} from './password-reset.util';

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
  hash: jest.fn().mockResolvedValue('hashed-password'),
}));

function baseUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u1',
    name: 'Ana',
    lastname: 'Perez',
    ci: '12345678',
    email: 'ana@example.com',
    passwordHash: 'stored-hash',
    role: 'CIUDADANO',
    isActive: true,
    failedLoginAttempts: 0,
    lockedUntil: null as Date | null,
    mustChangePassword: false,
    deletedAt: null as Date | null,
    createdAt: new Date(),
    updatedAt: new Date(),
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

describe('AuthService', () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      deleteMany: jest.fn(),
    },
    passwordReset: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  } as any;

  const jwtService = { sign: jest.fn() } as any;
  const emailService = {
    sendPasswordResetCode: jest.fn(),
    isConfigured: jest.fn().mockReturnValue(true),
  } as any;

  let service: AuthService;

  function mockLoginUser(
    user: ReturnType<typeof baseUser>,
    state: { failedLoginAttempts: number; lockedUntil: Date | null } = {
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  ) {
    prisma.user.findUnique.mockImplementation(({ where }: any) => {
      if (where.id) {
        return Promise.resolve({
          failedLoginAttempts: state.failedLoginAttempts,
          lockedUntil: state.lockedUntil,
        });
      }
      return Promise.resolve(user);
    });
    prisma.user.update.mockImplementation(({ data }: any) => {
      if (typeof data.failedLoginAttempts === 'number') {
        state.failedLoginAttempts = data.failedLoginAttempts;
      }
      if (data.lockedUntil !== undefined) {
        state.lockedUntil = data.lockedUntil;
      }
      return Promise.resolve({ ...user, ...data });
    });
    return state;
  }

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.$transaction.mockImplementation((fn: any) => fn(prisma));
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 0 });
    prisma.passwordReset.updateMany.mockResolvedValue({ count: 0 });
    prisma.passwordReset.create.mockResolvedValue({ id: 'pr' });
    prisma.passwordReset.update.mockResolvedValue({});
    prisma.user.update.mockResolvedValue({});
    prisma.user.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'new-user', ...data }),
    );
    jwtService.sign.mockReturnValue('access-token');
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
    emailService.sendPasswordResetCode.mockResolvedValue(true);
    service = new AuthService(prisma, jwtService, emailService);
  });

  it('rechaza soft-deleted o inactivo con 403 ACCOUNT_DISABLED', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ deletedAt: new Date() }),
    );
    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'x',
        client: 'app',
      }),
      403,
      ErrorCode.ACCOUNT_DISABLED,
      'Esta cuenta está desactivada; contacta al administrador',
    );

    prisma.user.findUnique.mockResolvedValue(baseUser({ isActive: false }));
    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'x',
        client: 'app',
      }),
      403,
      ErrorCode.ACCOUNT_DISABLED,
      'Esta cuenta está desactivada; contacta al administrador',
    );
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('login no revela existencia ni estado con contraseña incorrecta', async () => {
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    prisma.user.findUnique.mockResolvedValue(null);
    await expectAppError(
      service.login({
        identifier: 'nadie@example.com',
        password: 'mal',
        client: 'app',
      }),
      401,
      ErrorCode.INVALID_CREDENTIALS,
      'Credenciales inválidas',
    );
    expect(bcrypt.compare).toHaveBeenCalledWith('mal', DUMMY_PASSWORD_HASH);

    (bcrypt.compare as jest.Mock).mockClear();
    prisma.user.findUnique.mockResolvedValue(baseUser({ isActive: false }));
    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'mal',
        client: 'app',
      }),
      401,
      ErrorCode.INVALID_CREDENTIALS,
      'Credenciales inválidas',
    );
    expect(bcrypt.compare).toHaveBeenCalledWith('mal', DUMMY_PASSWORD_HASH);

    (bcrypt.compare as jest.Mock).mockClear();
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ deletedAt: new Date() }),
    );
    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'mal',
        client: 'app',
      }),
      401,
      ErrorCode.INVALID_CREDENTIALS,
      'Credenciales inválidas',
    );
    expect(bcrypt.compare).toHaveBeenCalledWith('mal', DUMMY_PASSWORD_HASH);

    mockLoginUser(baseUser(), {
      failedLoginAttempts: 5,
      lockedUntil: new Date(Date.now() + 60_000),
    });
    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'mal',
        client: 'app',
      }),
      401,
      ErrorCode.INVALID_CREDENTIALS,
      'Credenciales inválidas',
    );
    expect(prisma.$queryRaw).toHaveBeenCalled();
  });

  it('bloquea tras 5 intentos fallidos por 15 minutos', async () => {
    const user = baseUser();
    const state = mockLoginUser(user);
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    for (let i = 0; i < 4; i += 1) {
      await expectAppError(
        service.login({
          identifier: 'ana@example.com',
          password: 'mal',
          client: 'app',
        }),
        401,
        ErrorCode.INVALID_CREDENTIALS,
        'Credenciales inválidas',
      );
    }

    const beforeFifth = Date.now();
    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'mal',
        client: 'app',
      }),
      401,
      ErrorCode.INVALID_CREDENTIALS,
      'Credenciales inválidas',
    );
    const afterFifth = Date.now();

    expect(state.lockedUntil).toBeInstanceOf(Date);
    expect(state.lockedUntil!.getTime()).toBeGreaterThanOrEqual(
      beforeFifth + LOCK_MS - 1000,
    );
    expect(state.lockedUntil!.getTime()).toBeLessThanOrEqual(
      afterFifth + LOCK_MS + 1000,
    );

    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'mal',
        client: 'app',
      }),
      401,
      ErrorCode.INVALID_CREDENTIALS,
      'Credenciales inválidas',
    );

    (bcrypt.compare as jest.Mock).mockResolvedValueOnce(true);
    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'bien',
        client: 'app',
      }),
      403,
      ErrorCode.ACCOUNT_LOCKED,
      'Demasiados intentos fallidos. Intenta de nuevo en 15 minutos',
    );
  });

  it('login admin rechaza CIUDADANO con 403 Solo personal autorizado', async () => {
    mockLoginUser(baseUser({ role: 'CIUDADANO' }));

    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'ok',
        client: 'admin',
      }),
      403,
      ErrorCode.FORBIDDEN,
      'Solo personal autorizado',
    );
  });

  it('login app rechaza ADMIN/SUPPORT/SE con 403 Esta app es solo para ciudadanos', async () => {
    for (const role of ['ADMIN', 'SUPPORT', 'SE']) {
      mockLoginUser(baseUser({ role }));
      await expectAppError(
        service.login({
          identifier: 'ana@example.com',
          password: 'ok',
          client: 'app',
        }),
        403,
        ErrorCode.FORBIDDEN,
        'Esta app es solo para ciudadanos',
      );
    }
  });

  it('login de ciudadano con client admin no crea refresh token', async () => {
    mockLoginUser(baseUser({ role: 'CIUDADANO' }));

    await expectAppError(
      service.login({
        identifier: 'ana@example.com',
        password: 'ok',
        client: 'admin',
      }),
      403,
      ErrorCode.FORBIDDEN,
      'Solo personal autorizado',
    );
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('login exitoso devuelve accessToken, refreshToken y user sin passwordHash y guarda sha256', async () => {
    mockLoginUser(baseUser());

    const result = await service.login({
      identifier: 'Ana@Example.com',
      password: 'ok',
      client: 'app',
    });

    expect(result.accessToken).toBe('access-token');
    expect(result.refreshToken).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(result.user).toEqual({
      id: 'u1',
      name: 'Ana',
      lastname: 'Perez',
      ci: '12345678',
      email: 'ana@example.com',
      role: 'CIUDADANO',
      mustChangePassword: false,
    });
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'u1',
        tokenHash: hashToken(result.refreshToken),
        expiresAt: expect.any(Date),
      }),
    });
    const expiresAt = prisma.refreshToken.create.mock.calls[0][0].data
      .expiresAt as Date;
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(
      Date.now() + REFRESH_TTL_MS - 2000,
    );
    expect(jwtService.sign).toHaveBeenCalledWith(
      { sub: 'u1', role: 'CIUDADANO' },
      expect.objectContaining({ expiresIn: '15m' }),
    );
  });

  it('refresh rota el token: borra el anterior y crea uno nuevo', async () => {
    const stored = {
      id: 'rt1',
      userId: 'u1',
      tokenHash: hashToken('old-token'),
      expiresAt: new Date(Date.now() + 60_000),
    };
    prisma.refreshToken.findUnique.mockResolvedValue(stored);
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue(baseUser());

    const result = await service.refresh('old-token');

    expect(prisma.refreshToken.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: hashToken('old-token') },
    });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { id: 'rt1', expiresAt: { gt: expect.any(Date) } },
    });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'u1',
        tokenHash: hashToken(result.refreshToken),
      }),
    });
    expect(result.refreshToken).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(result.accessToken).toBe('access-token');
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('refresh reutilizado devuelve 401 REFRESH_INVALID', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt1',
      userId: 'u1',
      tokenHash: hashToken('old-token'),
      expiresAt: new Date(Date.now() + 60_000),
    });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 0 });

    await expectAppError(
      service.refresh('old-token'),
      401,
      ErrorCode.REFRESH_INVALID,
      'Sesión expirada. Inicia sesión de nuevo',
    );
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('refresh concurrente: solo uno gana cuando el delete devuelve count 0', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt1',
      userId: 'u1',
      tokenHash: hashToken('same-token'),
      expiresAt: new Date(Date.now() + 60_000),
    });
    prisma.refreshToken.deleteMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    prisma.user.findUnique.mockResolvedValue(baseUser());

    const results = await Promise.allSettled([
      service.refresh('same-token'),
      service.refresh('same-token'),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(AppException);
    expect((rejected[0].reason as AppException).code).toBe(
      ErrorCode.REFRESH_INVALID,
    );
    expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('refresh expirado devuelve 401 REFRESH_INVALID', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt1',
      userId: 'u1',
      tokenHash: hashToken('old-token'),
      expiresAt: new Date(Date.now() - 1000),
    });

    await expectAppError(
      service.refresh('old-token'),
      401,
      ErrorCode.REFRESH_INVALID,
      'Sesión expirada. Inicia sesión de nuevo',
    );
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  it('logout borra el refresh token por hash', async () => {
    await service.logout('refresh-token');

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { tokenHash: hashToken('refresh-token') },
    });
  });

  it('changePassword verifica la actual, actualiza hash, limpia mustChangePassword, revoca refresh tokens y devuelve sesión nueva', async () => {
    prisma.user.findUnique.mockResolvedValue(
      baseUser({ mustChangePassword: true }),
    );

    const result = await service.changePassword('u1', {
      currentPassword: 'Actual123!',
      newPassword: 'Nueva123!',
    });

    expect(bcrypt.compare).toHaveBeenCalledWith('Actual123!', 'stored-hash');
    expect(bcrypt.hash).toHaveBeenCalledWith('Nueva123!', 12);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { passwordHash: 'hashed-password', mustChangePassword: false },
    });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'u1',
        tokenHash: hashToken(result.refreshToken),
      }),
    });
    expect(result.accessToken).toBe('access-token');
    expect(result.refreshToken).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(result.user.mustChangePassword).toBe(false);
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('changePassword con contraseña actual incorrecta devuelve 401', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expectAppError(
      service.changePassword('u1', {
        currentPassword: 'Mala123!',
        newPassword: 'Nueva123!',
      }),
      401,
      ErrorCode.INVALID_CREDENTIALS,
      'La contraseña actual no es correcta',
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('register crea solo CIUDADANO con email en minúsculas y ci normalizada', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    const result = await service.register({
      name: 'Luis',
      lastname: 'Gomez',
      ci: ' 12345678 ',
      email: 'Luis@Example.COM',
      password: 'Valida123!',
    });

    expect(bcrypt.hash).toHaveBeenCalledWith('Valida123!', 12);
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: 'Luis',
        lastname: 'Gomez',
        ci: '12345678',
        email: 'luis@example.com',
        role: 'CIUDADANO',
        mustChangePassword: false,
        passwordHash: 'hashed-password',
      }),
    });
    expect(result).toMatchObject({
      id: 'new-user',
      email: 'luis@example.com',
      ci: '12345678',
      role: 'CIUDADANO',
      mustChangePassword: false,
    });
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('register con email o ci de cuenta soft-deleted responde 409 Esta cuenta está desactivada; contacta al administrador', async () => {
    const deleted = baseUser({ deletedAt: new Date() });

    prisma.user.findUnique.mockResolvedValueOnce(deleted);
    await expectAppError(
      service.register({
        name: 'Luis',
        lastname: 'Gomez',
        ci: '12345678',
        email: 'ana@example.com',
        password: 'Valida123!',
      }),
      409,
      ErrorCode.CONFLICT,
      'Esta cuenta está desactivada; contacta al administrador',
    );

    prisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(deleted);
    await expectAppError(
      service.register({
        name: 'Luis',
        lastname: 'Gomez',
        ci: '12345678',
        email: 'nuevo@example.com',
        password: 'Valida123!',
      }),
      409,
      ErrorCode.CONFLICT,
      'Esta cuenta está desactivada; contacta al administrador',
    );
  });

  it('register con email o ci activo responde 409', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(baseUser());
    await expectAppError(
      service.register({
        name: 'Luis',
        lastname: 'Gomez',
        ci: '99999999',
        email: 'ana@example.com',
        password: 'Valida123!',
      }),
      409,
      ErrorCode.CONFLICT,
      'Ya existe un usuario con ese email',
    );

    prisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(baseUser());
    await expectAppError(
      service.register({
        name: 'Luis',
        lastname: 'Gomez',
        ci: '12345678',
        email: 'nuevo@example.com',
        password: 'Valida123!',
      }),
      409,
      ErrorCode.CONFLICT,
      'Ya existe un usuario con esa cédula',
    );
  });

  it('updateMe rechaza email duplicado con 409', async () => {
    const current = baseUser();
    const other = baseUser({ id: 'u2', email: 'otro@example.com' });
    prisma.user.findUnique.mockImplementation(({ where }: any) => {
      if (where.id) return Promise.resolve(current);
      if (where.email) return Promise.resolve(other);
      return Promise.resolve(null);
    });

    await expectAppError(
      service.updateMe('u1', { email: 'Otro@Example.com' }),
      409,
      ErrorCode.CONFLICT,
      'Ya existe un usuario con ese email',
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('forgotPassword siempre resuelve con 200 y guarda hash del código y expiración de 10 minutos', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    const before = Date.now();

    await expect(
      service.forgotPassword('Ana@Example.com', '1.2.3.4'),
    ).resolves.toBeUndefined();

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'ana@example.com' },
    });
    expect(prisma.passwordReset.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', consumedAt: null },
      data: { consumedAt: expect.any(Date) },
    });
    expect(emailService.sendPasswordResetCode).toHaveBeenCalledWith(
      'ana@example.com',
      expect.any(String),
      10,
    );
    const code = emailService.sendPasswordResetCode.mock.calls[0][1] as string;
    expect(code).toMatch(/^\d{6}$/);
    expect(prisma.passwordReset.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'u1',
        codeHash: hashResetCode(code),
        requestedIp: '1.2.3.4',
        codeExpiresAt: expect.any(Date),
      }),
    });
    const expiresAt = prisma.passwordReset.create.mock.calls[0][0].data
      .codeExpiresAt as Date;
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + RESET_CODE_TTL_MS - 1000,
    );
    expect(expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + RESET_CODE_TTL_MS + 1000,
    );
  });

  it('forgotPassword de email inexistente no lanza', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.forgotPassword('nadie@example.com', undefined),
    ).resolves.toBeUndefined();
    expect(prisma.passwordReset.create).not.toHaveBeenCalled();
    expect(emailService.sendPasswordResetCode).not.toHaveBeenCalled();
  });

  it('verifyResetCode con código incorrecto incrementa codeAttempts', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    prisma.passwordReset.findFirst.mockResolvedValue({
      id: 'pr1',
      userId: 'u1',
      codeHash: hashResetCode('123456'),
      codeAttempts: 0,
      codeExpiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });

    await expectAppError(
      service.verifyResetCode('ana@example.com', '999999'),
      400,
      ErrorCode.INVALID_RESET_CODE,
      INVALID_CODE_MESSAGE,
    );
    expect(prisma.passwordReset.update).toHaveBeenCalledWith({
      where: { id: 'pr1' },
      data: { codeAttempts: { increment: 1 } },
    });
  });

  it('verifyResetCode tras 5 intentos devuelve 400 Código inválido o expirado.', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    prisma.passwordReset.findFirst.mockResolvedValue({
      id: 'pr1',
      userId: 'u1',
      codeHash: hashResetCode('123456'),
      codeAttempts: RESET_CODE_MAX_ATTEMPTS,
      codeExpiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });

    await expectAppError(
      service.verifyResetCode('ana@example.com', '123456'),
      400,
      ErrorCode.INVALID_RESET_CODE,
      'Código inválido o expirado.',
    );
    expect(prisma.passwordReset.update).not.toHaveBeenCalled();
  });

  it('verifyResetCode correcto devuelve resetToken y marca consumedAt', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    prisma.passwordReset.findFirst.mockResolvedValue({
      id: 'pr1',
      userId: 'u1',
      codeHash: hashResetCode('123456'),
      codeAttempts: 0,
      codeExpiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });
    const before = Date.now();

    const result = await service.verifyResetCode('ana@example.com', '123456');

    expect(result.resetToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(prisma.passwordReset.update).toHaveBeenCalledWith({
      where: { id: 'pr1' },
      data: expect.objectContaining({
        consumedAt: expect.any(Date),
        codeExpiresAt: new Date(0),
        tokenHash: hashResetToken(result.resetToken),
        tokenExpiresAt: expect.any(Date),
      }),
    });
    const updateData = prisma.passwordReset.update.mock.calls[0][0].data;
    const tokenExpiresAt = updateData.tokenExpiresAt as Date;
    expect(tokenExpiresAt.getTime()).toBeGreaterThanOrEqual(
      before + RESET_TOKEN_TTL_MS - 1000,
    );
  });

  it('verifyResetCode rechaza dueño soft-deleted o inactivo', async () => {
    for (const override of [{ deletedAt: new Date() }, { isActive: false }]) {
      prisma.user.findUnique.mockResolvedValue(baseUser(override));
      await expectAppError(
        service.verifyResetCode('ana@example.com', '123456'),
        400,
        ErrorCode.INVALID_RESET_CODE,
        INVALID_CODE_MESSAGE,
      );
    }
    expect(prisma.passwordReset.findFirst).not.toHaveBeenCalled();
    expect(prisma.passwordReset.update).not.toHaveBeenCalled();
  });

  it('resetPassword rechaza dueño soft-deleted o inactivo', async () => {
    prisma.passwordReset.findFirst.mockResolvedValue({
      id: 'pr1',
      userId: 'u1',
      tokenHash: hashResetToken('reset-token'),
      tokenExpiresAt: new Date(Date.now() + 60_000),
      consumedAt: new Date(),
    });

    for (const override of [{ deletedAt: new Date() }, { isActive: false }]) {
      prisma.user.findUnique.mockResolvedValue(baseUser(override));
      await expectAppError(
        service.resetPassword('reset-token', 'Nueva123!'),
        400,
        ErrorCode.INVALID_RESET_CODE,
        INVALID_TOKEN_MESSAGE,
      );
    }
    expect(bcrypt.hash).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('resetPassword quema el token y actualiza la contraseña', async () => {
    prisma.passwordReset.findFirst.mockResolvedValue({
      id: 'pr1',
      userId: 'u1',
      tokenHash: hashResetToken('reset-token'),
      tokenExpiresAt: new Date(Date.now() + 60_000),
      consumedAt: new Date(),
    });
    prisma.user.findUnique.mockResolvedValue(baseUser());

    await service.resetPassword('reset-token', 'Nueva123!');

    expect(bcrypt.hash).toHaveBeenCalledWith('Nueva123!', 12);
    expect(prisma.passwordReset.update).toHaveBeenCalledWith({
      where: { id: 'pr1' },
      data: { tokenExpiresAt: new Date(0) },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { passwordHash: 'hashed-password', mustChangePassword: false },
    });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  it('resetPassword con token inválido devuelve 400 Enlace inválido o expirado.', async () => {
    prisma.passwordReset.findFirst.mockResolvedValue(null);

    await expectAppError(
      service.resetPassword('token-malo', 'Nueva123!'),
      400,
      ErrorCode.INVALID_RESET_CODE,
      INVALID_TOKEN_MESSAGE,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
