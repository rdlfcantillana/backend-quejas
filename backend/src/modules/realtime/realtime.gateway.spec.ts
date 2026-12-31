import { Logger } from '@nestjs/common';
import type { Server, Socket } from 'socket.io';
import { RealtimeGateway } from './realtime.gateway';

function makeSocket(auth: Record<string, unknown>) {
  return {
    handshake: { auth },
    data: {} as Record<string, unknown>,
    join: jest.fn().mockResolvedValue(undefined),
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

type MiddlewareFn = (
  socket: Socket,
  next: (err?: Error) => void,
) => Promise<void> | void;

function makeServer() {
  const middlewares: MiddlewareFn[] = [];
  const use = jest.fn((fn: MiddlewareFn) => {
    middlewares.push(fn);
    return server;
  });
  const server = { use } as unknown as Server;
  return { server, use, middlewares };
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
  let middlewares: MiddlewareFn[];

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    gateway = new RealtimeGateway(jwt, prisma, realtime);
    const made = makeServer();
    middlewares = made.middlewares;
    gateway.afterInit(made.server);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function runMiddleware(socket: ReturnType<typeof makeSocket>) {
    const middleware = middlewares[0];
    expect(middleware).toBeDefined();
    let markCalled = () => {};
    const nextCalled = new Promise<void>((resolve) => {
      markCalled = resolve;
    });
    const next = jest.fn(() => markCalled());
    await middleware(socket as unknown as Socket, next);
    await nextCalled;
    return next;
  }

  it('afterInit adjunta el servidor y registra el middleware de conexión', () => {
    const made = makeServer();
    gateway.afterInit(made.server);
    expect(realtime.attachServer).toHaveBeenCalledWith(made.server);
    expect(made.use).toHaveBeenCalledWith(expect.any(Function));
  });

  it('rechaza conexión sin token con connect_error UNAUTHORIZED sin consultar JWT ni BD', async () => {
    const socket = makeSocket({});
    const next = await runMiddleware(socket);

    expect(next).toHaveBeenCalledWith(new Error('UNAUTHORIZED'));
    expect(socket.data.user).toBeUndefined();
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rechaza token vacío o tipo inválido', async () => {
    for (const auth of [{ token: '   ' }, { token: 123 }, {}]) {
      const socket = makeSocket(auth);
      const next = await runMiddleware(socket);
      expect(next).toHaveBeenCalledWith(new Error('UNAUTHORIZED'));
      expect(socket.data.user).toBeUndefined();
    }
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('rechaza token inválido o expirado', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));
    const socket = makeSocket({ token: 'token-invalido' });

    const next = await runMiddleware(socket);

    expect(jwt.verifyAsync).toHaveBeenCalledWith('token-invalido');
    expect(next).toHaveBeenCalledWith(new Error('UNAUTHORIZED'));
    expect(socket.data.user).toBeUndefined();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rechaza payload sin sub', async () => {
    jwt.verifyAsync.mockResolvedValue({ role: 'ADMIN' });
    const socket = makeSocket({ token: 'token' });

    const next = await runMiddleware(socket);

    expect(next).toHaveBeenCalledWith(new Error('UNAUTHORIZED'));
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(socket.data.user).toBeUndefined();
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

      const next = await runMiddleware(socket);

      expect(next).toHaveBeenCalledWith(new Error('UNAUTHORIZED'));
      expect(socket.data.user).toBeUndefined();
    }
  });

  it('registra warning del rechazo sin filtrar el token', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));
    const socket = makeSocket({ token: 'secreto-token-xyz' });

    await runMiddleware(socket);

    const calls = (Logger.prototype.warn as unknown as jest.Mock).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    for (const args of calls) {
      expect(JSON.stringify(args)).not.toContain('secreto-token-xyz');
    }
  });

  it('no selecciona passwordHash al recargar el usuario', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 'u1', role: 'ADMIN' });
    prisma.user.findUnique.mockResolvedValue(dbUser());
    const socket = makeSocket({ token: 'Bearer token' });

    const next = await runMiddleware(socket);

    expect(next).toHaveBeenCalledWith();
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

  it('autentica y guarda el usuario validado en socket.data.user', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 'u1', role: 'ADMIN' });
    prisma.user.findUnique.mockResolvedValue(dbUser());
    const socket = makeSocket({ token: 'Bearer token' });

    const next = await runMiddleware(socket);

    expect(next).toHaveBeenCalledWith();
    expect(socket.data.user).toEqual({ id: 'u1', role: 'ADMIN' });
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

      await runMiddleware(socket);
      await gateway.handleConnection(socket as unknown as Socket);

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

    const next = await runMiddleware(socket);
    await gateway.handleConnection(socket as unknown as Socket);

    expect(next).toHaveBeenCalledWith();
    expect(jwt.verifyAsync).toHaveBeenCalledWith('token-crudo');
    expect(socket.join).toHaveBeenCalledWith('user:u1');
  });

  it('handleConnection no une rooms si el middleware no guardó usuario', async () => {
    const socket = makeSocket({});

    await gateway.handleConnection(socket as unknown as Socket);

    expect(socket.join).not.toHaveBeenCalled();
  });
});
