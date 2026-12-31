import { createHash } from 'crypto';

/**
 * Hash de un token de un solo uso (refresh token / reset token).
 * Nunca se persiste el valor plano: la BD guarda únicamente el SHA-256.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
