import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { hashToken } from '../../common/utils/token.util';

export const RESET_CODE_TTL_MS = 10 * 60 * 1000;
export const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
export const RESET_CODE_MAX_ATTEMPTS = 5;

function resetSecret(): string {
  const secret = process.env.PASSWORD_RESET_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      'PASSWORD_RESET_SECRET (o JWT_SECRET) no está definido: no se puede hashear el código de recuperación.',
    );
  }
  return secret;
}

/** Código de 6 dígitos criptográficamente aleatorio. */
export function generateResetCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/**
 * HMAC-SHA256 del código con un secreto del servidor. El código nunca se
 * persiste en claro: un volcado de la BD no permite reutilizarlo.
 */
export function hashResetCode(code: string): string {
  return createHmac('sha256', resetSecret()).update(code).digest('hex');
}

/** Comparación en tiempo constante entre el código recibido y el hash guardado. */
export function resetCodeMatches(code: string, storedHash: string): boolean {
  const received = Buffer.from(hashResetCode(code), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  if (received.length !== stored.length) return false;
  return timingSafeEqual(received, stored);
}

/** Token de enlace: 32 bytes aleatorios en base64url (43 caracteres). */
export function generateResetToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Hash del token de enlace: SHA-256, igual que el resto de tokens de un uso. */
export function hashResetToken(token: string): string {
  return hashToken(token);
}

/** Mensaje idéntico para correo existente o inexistente (anti-enumeración). */
export const FORGOT_PASSWORD_MESSAGE =
  'Si el correo está registrado, recibirás un código de recuperación.';

export const INVALID_CODE_MESSAGE = 'Código inválido o expirado.';
export const INVALID_TOKEN_MESSAGE = 'Enlace inválido o expirado.';
