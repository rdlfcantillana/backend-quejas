import { Logger } from '@nestjs/common';
import type { Server, Socket } from 'socket.io';
import { RealtimeGateway } from './realtime.gateway';

function makeSocket(auth: Record<string, unknown>) {
  return {
    handshake: { auth },
    data: {} as Record<string, unknown>,
    join: jest.fn().mockResolvedValue(undefined),
    disconnect: jest.fn(),
  };
}

function dbUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u1',
    role: 'ADMIN',
    isActive: true,
    deletedAt: null,
    mustChangePassword: false,
    ...overrides,
  };
}

describe('RealtimeGateway', () => {
  const jwt = {
    verifyAsync: jest.fn(),
  } as any;
  const prisma = {
    user: {
      findUnique: jest.fn(),
    },
  } as any;
  const realtime = {
    attachServer: jest.fn(),
    emitToStaff: jest.fn(),
    emitToUser: jest.fn(),
    emitToUsers: jest.fn(),
  } as any;

  let gateway: RealtimeGateway;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    gateway = new RealtimeGateway(jwt, prisma, realtime);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('afterInit adjunta el servidor socket al RealtimeService', () => {
    const server = {} as Server;
    gateway.afterInit(server);
    expect(realtime.attachServer).toHaveBeenCalledWith(server);
  });

  it('rechaza conexión sin token sin consultar el JWT ni la BD', async () => {
    const socket = makeSocket({});
    await gateway.handleConnection(socket as unknown as Socket);

    expect(socket.disconnect).toHaveBeenCalledWith(true);
    expect(socket.join).not.toHaveBeenCalled();
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rechaza token vacío o tipo inválido', async () => {
    for (const auth of [{ token: '   ' }, { token: 123 }, {}]) {
      const socket = makeSocket(auth);
      await gateway.handleConnection(socket as unknown as Socket);
      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(socket.join).not.toHaveBeenCalled();
    }
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('rechaza token inválido o expirado', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));
    const socket = makeSocket({ token: 'token-invalido' });

    await gateway.handleConnection(socket as unknown as Socket);

    expect(jwt.verifyAsync).toHaveBeenCalledWith('token-invalido');
    expect(socket.disconnect).toHaveBeenCalledWith(true);
    expect(socket.join).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rechaza payload sin sub', async () => {
    jwt.verifyAsync.mockResolvedValue({ role: 'ADMIN' });
    const socket = makeSocket({ token: 'token' });

    await gateway.handleConnection(socket as unknown as Socket);

    expect(socket.disconnect).toHaveBeenCalledWith(true);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('rechaza usuario inexistente, eliminado, inactivo o con mustChangePassword', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 'u1', role: 'ADMIN' });
    const cases = [
      null,
      dbUser({ deletedAt: new Date('2026-12-01T00:00:00.000Z') }),
      dbUser({ isActive: false }),
      dbUser({ mustChangePassword: true }),
    ];

    for (const user of cases) {
      prisma.user.findUnique.mockResolvedValueOnce(user);
      const socket = makeSocket({ token: 'Bearer token' });

      await gateway.handleConnection(socket as unknown as Socket);

      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(socket.join).not.toHaveBeenCalled();
    }
  });

  it('no selecciona passwordHash al recargar el usuario', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 'u1', role: 'ADMIN' });
    prisma.user.findUnique.mockResolvedValue(dbUser());
    const socket = makeSocket({ token: 'Bearer token' });

    await gateway.handleConnection(socket as unknown as Socket);

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'u1' },
      select: {
        id: true,
        role: true,
        isActive: true,
        deletedAt: true,
        mustChangePassword: true,
      },
    });
  });

  it.each([
    ['ADMIN', true],
    ['SUPPORT', true],
    ['SE', false],
    ['CIUDADANO', false],
  ] as const)(
    'usuario %s se une a user:<id> y %s a staff',
    async (role, joinsStaff) => {
      jwt.verifyAsync.mockResolvedValue({ sub: 'u1', role });
      prisma.user.findUnique.mockResolvedValue(dbUser({ role }));
      const socket = makeSocket({ token: 'Bearer token' });

      await gateway.handleConnection(socket as unknown as Socket);

      expect(socket.disconnect).not.toHaveBeenCalled();
      expect(socket.data.user).toEqual({ id: 'u1', role });
      expect(socket.join).toHaveBeenCalledWith('user:u1');
      if (joinsStaff) {
        expect(socket.join).toHaveBeenCalledWith('staff');
      } else {
        expect(socket.join).not.toHaveBeenCalledWith('staff');
      }
    },
  );

  it('acepta token crudo sin prefijo Bearer', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 'u1', role: 'CIUDADANO' });
    prisma.user.findUnique.mockResolvedValue(dbUser({ role: 'CIUDADANO' }));
    const socket = makeSocket({ token: 'token-crudo' });

    await gateway.handleConnection(socket as unknown as Socket);

    expect(jwt.verifyAsync).toHaveBeenCalledWith('token-crudo');
    expect(socket.join).toHaveBeenCalledWith('user:u1');
  });
});
