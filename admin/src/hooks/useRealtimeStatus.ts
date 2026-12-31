import { useSyncExternalStore } from 'react';
import { getRealtimeConnected, subscribeRealtimeStatus } from '@/api/realtime';

/** Estado de la conexión Socket.IO (true cuando está conectada). */
export function useRealtimeStatus(): boolean {
  return useSyncExternalStore(
    subscribeRealtimeStatus,
    getRealtimeConnected,
    () => false,
  );
}
