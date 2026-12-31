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
  }

  async handleConnection(client: Socket): Promise<void> {
    const token = extractToken(client.handshake.auth);
    if (!token) {
      this.reject(client, 'token ausente');
      return;
    }

    try {
      const payload = await this.jwt.verifyAsync<RealtimeJwtPayload>(token);
      if (typeof payload?.sub !== 'string' || payload.sub.length === 0) {
        this.reject(client, 'token inválido');
        return;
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
        this.reject(client, 'usuario no autorizado');
        return;
      }

      const socketUser: RealtimeSocketUser = {
        id: user.id,
        role: user.role,
      };
      (client.data as Record<string, unknown>).user = socketUser;

      await client.join(userRoom(user.id));
      if (STAFF_ROLES.includes(user.role)) {
        await client.join(STAFF_ROOM);
      }
    } catch {
      this.reject(client, 'token inválido o expirado');
    }
  }

  private reject(client: Socket, reason: string): void {
    this.logger.warn(`Conexión WebSocket rechazada: ${reason}`);
    client.disconnect(true);
  }
}
