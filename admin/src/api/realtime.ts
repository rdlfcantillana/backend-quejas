import { io } from 'socket.io-client';
import type { QueryClient } from '@tanstack/react-query';
import { refreshAccessToken } from '@/api/client';
import { eventToQueryKeys, REALTIME_EVENTS } from '@/api/realtimeEvents';
import { canAttemptAuthRefresh, isAuthSocketError } from '@/lib/realtime';

export interface ConnectRealtimeOptions {
  /** Devuelve el access token vigente (solo memoria). */
  getToken: () => string | null;
  queryClient: QueryClient;
}

export interface RealtimeConnection {
  disconnect: () => void;
}

let realtimeConnected = false;
let lastAuthRefreshAt: number | null = null;
const statusListeners = new Set<() => void>();

function setRealtimeConnected(value: boolean): void {
  if (realtimeConnected === value) return;
  realtimeConnected = value;
  for (const listener of statusListeners) listener();
}

export function getRealtimeConnected(): boolean {
  return realtimeConnected;
}

export function subscribeRealtimeStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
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

  let active = true;

  socket.on('connect', () => {
    lastAuthRefreshAt = null;
    setRealtimeConnected(true);
  });

  socket.on('disconnect', () => {
    setRealtimeConnected(false);
  });

  socket.on('connect_error', (error: Error) => {
    setRealtimeConnected(false);
    if (!active || !isAuthSocketError(error?.message)) return;

    const now = Date.now();
    if (!canAttemptAuthRefresh(now, lastAuthRefreshAt)) return;
    lastAuthRefreshAt = now;

    void refreshAccessToken()
      .then(() => {
        if (active && socket.disconnected) {
          socket.connect();
        }
      })
      .catch(() => {
        // El interceptor HTTP existente gestiona la expiración de sesión.
      });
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
      active = false;
      setRealtimeConnected(false);
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
