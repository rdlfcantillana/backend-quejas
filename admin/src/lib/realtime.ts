export const SOCKET_AUTH_REFRESH_MIN_INTERVAL_MS = 15_000;

const AUTH_ERROR_PATTERNS = [
  /unauthori[sz]ed/i,
  /no autorizado/i,
  /(?:token|jwt|sesi[oó]n).*(?:inv[aá]lid[oa]|expirad[oa]|ausente|missing|expired|invalid)/i,
  /(?:inv[aá]lid[oa]|expirad[oa]|missing|expired|invalid).*(?:token|jwt|sesi[oó]n)/i,
];

/**
 * Detecta errores de `connect_error` de Socket.IO provocados por un token
 * ausente, inválido o expirado. El gateway rechaza con `Error('UNAUTHORIZED')`.
 */
export function isAuthSocketError(message: string | null | undefined): boolean {
  if (typeof message !== 'string') return false;
  const trimmed = message.trim();
  if (!trimmed) return false;
  return AUTH_ERROR_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Estado efectivo de la conexión en vivo: requiere socket conectado y que el
 * navegador reporte conectividad. Si el navegador está offline, el estado es
 * `false` de inmediato sin esperar al ping timeout de Socket.IO.
 */
export function resolveRealtimeConnected(
  socketConnected: boolean,
  browserOnline: boolean,
): boolean {
  return socketConnected && browserOnline;
}

/**
 * Retardo antes de mostrar el indicador "Sin conexión en vivo". Si el
 * navegador reporta `navigator.onLine === false` no se espera: el aviso aparece
 * de inmediato. Con el navegador online se mantiene el retardo para evitar
 * parpadeos ante reconexiones breves del socket.
 */
export function offlineIndicatorDelayMs(
  browserOnline: boolean,
  defaultDelayMs: number,
): number {
  return browserOnline ? defaultDelayMs : 0;
}

/**
 * Limita a un refresh de token por ventana (15 s por defecto) ante una ráfaga
 * de `connect_error` de autenticación.
 */
export function canAttemptAuthRefresh(
  now: number,
  lastAttemptAt: number | null,
  minIntervalMs: number = SOCKET_AUTH_REFRESH_MIN_INTERVAL_MS,
): boolean {
  if (lastAttemptAt === null) return true;
  return now - lastAttemptAt >= minIntervalMs;
}
