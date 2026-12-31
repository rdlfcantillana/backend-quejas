/**
 * Elimina credenciales de cualquier payload antes de salir por HTTP.
 *
 * El interceptor global envuelve cualquier respuesta y algunos servicios
 * devuelven el registro Prisma completo, lo que podría filtrar `passwordHash`
 * al cliente. Esta limpieza es la última barrera: no sustituye el uso de
 * `select` en los servicios.
 */
const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'refreshToken',
  'refreshTokenHash',
  'tokenHash',
  'resetToken',
]);

type Json =
  | null
  | undefined
  | string
  | number
  | boolean
  | Date
  | Json[]
  | { [key: string]: Json };

export function sanitizeResponse<T>(value: T): T {
  return sanitizeValue(value as unknown as Json) as unknown as T;
}

function sanitizeValue(value: Json): Json {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (typeof value !== 'object') return value;

  const source = value as Record<string, Json>;
  const clean: Record<string, Json> = {};
  for (const key of Object.keys(source)) {
    if (SENSITIVE_KEYS.has(key)) continue;
    clean[key] = sanitizeValue(source[key]);
  }
  return clean;
}
