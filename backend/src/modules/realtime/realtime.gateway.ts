import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { Role } from '../../../generated/client';
import { resolveCorsOrigins } from '../../common/utils/cors-origins.util';
import { PrismaService } from '../../config/prisma.service';
import { RealtimeService } from './realtime.service';
import { RealtimeSocketUser, STAFF_ROOM, userRoom } from './realtime.types';

interface RealtimeJwtPayload {
  sub?: string;
  role?: string;
}

export const SOCKET_UNAUTHORIZED_MESSAGE = 'UNAUTHORIZED';

const STAFF_ROLES: Role[] = ['ADMIN', 'SUPPORT'];

function extractToken(auth: unknown): string | null {
  if (auth === null || typeof auth !== 'object') return null;
  const raw: unknown = (auth as Record<string, unknown>).token;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const token = trimmed.toLowerCase().startsWith('bearer ')
    ? trimmed.slice(7).trim()
    : trimmed;
  return token.length > 0 ? token : null;
}

function readSocketUser(data: unknown): RealtimeSocketUser | null {
  if (data === null || typeof data !== 'object') return null;
  const raw: unknown = (data as Record<string, unknown>).user;
  if (raw === null || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.id !== 'string' || candidate.id.length === 0) {
    return null;
  }
  if (typeof candidate.role !== 'string') return null;
  return { id: candidate.id, role: candidate.role };
}

@WebSocketGateway({
  cors: {
    origin: resolveCorsOrigins(),
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  afterInit(server: Server): void {
    this.realtime.attachServer(server);
    server.use((socket, next) => {
      void this.authenticate(socket).then((error) => {
        if (error) next(error);
        else next();
      });
    });
  }

  async handleConnection(client: Socket): Promise<void> {
    const user = readSocketUser(client.data);
    if (!user) return;

    await client.join(userRoom(user.id));
    if (STAFF_ROLES.includes(user.role as Role)) {
      await client.join(STAFF_ROOM);
    }
  }

  private async authenticate(socket: Socket): Promise<Error | null> {
    const token = extractToken(socket.handshake.auth);
    if (!token) {
      return this.reject('token ausente');
    }

    try {
      const payload = await this.jwt.verifyAsync<RealtimeJwtPayload>(token);
      if (typeof payload?.sub !== 'string' || payload.sub.length === 0) {
        return this.reject('token inválido');
      }

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          role: true,
          isActive: true,
          deletedAt: true,
          mustChangePassword: true,
        },
      });
      if (
        !user ||
        user.deletedAt !== null ||
        user.isActive === false ||
        user.mustChangePassword
      ) {
        return this.reject('usuario no autorizado');
      }

      const socketUser: RealtimeSocketUser = {
        id: user.id,
        role: user.role,
      };
      (socket.data as Record<string, unknown>).user = socketUser;
      return null;
    } catch {
      return this.reject('token inválido o expirado');
    }
  }

  private reject(reason: string): Error {
    this.logger.warn(`Conexión WebSocket rechazada: ${reason}`);
    return new Error(SOCKET_UNAUTHORIZED_MESSAGE);
  }
}
