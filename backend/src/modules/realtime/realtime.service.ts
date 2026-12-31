import { Injectable, Logger } from '@nestjs/common';
import type { Server } from 'socket.io';
import {
  RealtimeEnvelope,
  RealtimeEvent,
  RealtimeEventPayloads,
  STAFF_ROOM,
  userRoom,
} from './realtime.types';

@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private server: Server | null = null;

  attachServer(server: Server): void {
    this.server = server;
  }

  emitToStaff<K extends RealtimeEvent>(
    event: K,
    payload: RealtimeEventPayloads[K],
  ): void {
    this.emitToRooms([STAFF_ROOM], event, payload);
  }

  emitToUser<K extends RealtimeEvent>(
    userId: string,
    event: K,
    payload: RealtimeEventPayloads[K],
  ): void {
    if (!userId) return;
    this.emitToRooms([userRoom(userId)], event, payload);
  }

  emitToUsers<K extends RealtimeEvent>(
    userIds: Array<string | null | undefined>,
    event: K,
    payload: RealtimeEventPayloads[K],
  ): void {
    const rooms = this.userRooms(userIds);
    if (rooms.length === 0) return;
    this.emitToRooms(rooms, event, payload);
  }

  private userRooms(userIds: Array<string | null | undefined>): string[] {
    const ids = new Set<string>();
    for (const userId of userIds) {
      if (userId) ids.add(userId);
    }
    return Array.from(ids, userRoom);
  }

  private emitToRooms<K extends RealtimeEvent>(
    rooms: string[],
    event: K,
    payload: RealtimeEventPayloads[K],
  ): void {
    const server = this.server;
    if (!server) {
      this.logger.warn(
        `Servidor de sockets no inicializado; evento ${event} no emitido`,
      );
      return;
    }

    try {
      const envelope: RealtimeEnvelope<K> = {
        event,
        at: new Date().toISOString(),
        ...payload,
      };
      let target = server.to(rooms[0]);
      for (const room of rooms.slice(1)) {
        target = target.to(room);
      }
      target.emit(event, envelope);
    } catch (error) {
      this.logger.warn(
        `No se pudo emitir el evento ${event}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
