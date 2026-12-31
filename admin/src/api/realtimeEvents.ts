export const REALTIME_EVENTS = [
  'complaint.created',
  'complaint.updated',
  'complaint.response.created',
  'complaint-type.changed',
  'notification.created',
] as const;

export type RealtimeEvent = (typeof REALTIME_EVENTS)[number];

/**
 * Mapeo puro evento del servidor -> query keys de React Query a invalidar.
 * Las query keys reales del admin cuelgan de `complaints`, `complaint-types`
 * y `notifications` (campana del Header).
 */
export function eventToQueryKeys(event: string): string[][] {
  switch (event) {
    case 'complaint.created':
    case 'complaint.updated':
    case 'complaint.response.created':
      return [['complaints']];
    case 'complaint-type.changed':
      return [['complaint-types'], ['complaints']];
    case 'notification.created':
      return [['notifications']];
    default:
      return [];
  }
}
