import { io } from 'socket.io-client';
import type { QueryClient } from '@tanstack/react-query';
import { eventToQueryKeys, REALTIME_EVENTS } from '@/api/realtimeEvents';

export interface ConnectRealtimeOptions {
  /** Devuelve el access token vigente (solo memoria). */
  getToken: () => string | null;
  queryClient: QueryClient;
}

export interface RealtimeConnection {
  disconnect: () => void;
}

/**
 * Conecta Socket.IO al mismo origen usando el proxy `/socket.io`.
 * El token viaja en `handshake.auth.token` (el gateway acepta JWT crudo o Bearer).
 */
export function connectRealtime({
  getToken,
  queryClient,
}: ConnectRealtimeOptions): RealtimeConnection {
  const socket = io(window.location.origin, {
    path: '/socket.io',
    auth: (cb) => cb({ token: getToken() ?? '' }),
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    randomizationFactor: 0.5,
  });

  const invalidate = (event: string) => {
    for (const queryKey of eventToQueryKeys(event)) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };

  for (const event of REALTIME_EVENTS) {
    socket.on(event, () => invalidate(event));
  }

  return {
    disconnect: () => {
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
