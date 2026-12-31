process.env.PASSWORD_RESET_SECRET = 'secreto-de-prueba-para-reset-0123456789';

import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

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
    lastLoginAt: null as Date | null,
    deletedAt: null as Date | null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('AuthService v4', () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
    },
    passwordReset: {
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  } as any;
  const jwtService = { sign: jest.fn().mockReturnValue('access-token') } as any;
  const emailService = {
    sendPasswordResetCode: jest.fn(),
  } as any;
  const settings = {
    getOrgName: jest.fn(),
  } as any;
  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.$transaction.mockImplementation((fn: any) => fn(prisma));
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt' });
    prisma.passwordReset.updateMany.mockResolvedValue({ count: 0 });
    prisma.passwordReset.create.mockResolvedValue({ id: 'pr' });
    prisma.user.update.mockResolvedValue({});
    jwtService.sign.mockReturnValue('access-token');
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    emailService.sendPasswordResetCode.mockResolvedValue(true);
    settings.getOrgName.mockResolvedValue('Línea de Quejas');
    service = new AuthService(prisma, jwtService, emailService, settings);
  });

  it('login exitoso actualiza lastLoginAt del usuario', async () => {
    const user = baseUser();
    prisma.user.findUnique.mockImplementation(({ where }: any) => {
      if (where.id) {
        return Promise.resolve({ failedLoginAttempts: 0, lockedUntil: null });
      }
      return Promise.resolve(user);
    });

    await service.login({
      identifier: 'ana@example.com',
      password: 'Valida123!',
      client: 'app',
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { lastLoginAt: expect.any(Date) },
    });
  });

  it('forgotPassword lee orgName de SettingsService y lo pasa al correo', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    settings.getOrgName.mockResolvedValue('Municipalidad de Prueba');

    await service.forgotPassword('ana@example.com', '127.0.0.1');

    expect(settings.getOrgName).toHaveBeenCalled();
    expect(emailService.sendPasswordResetCode).toHaveBeenCalledWith(
      'ana@example.com',
      expect.stringMatching(/^\d{6}$/),
      10,
      'Municipalidad de Prueba',
    );
  });

  it('forgotPassword cae a asunto sin prefijo si SettingsService falla', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    settings.getOrgName.mockRejectedValue(new Error('db caida'));

    await service.forgotPassword('ana@example.com', '127.0.0.1');

    expect(emailService.sendPasswordResetCode).toHaveBeenCalledWith(
      'ana@example.com',
      expect.stringMatching(/^\d{6}$/),
      10,
    );
  });
});
