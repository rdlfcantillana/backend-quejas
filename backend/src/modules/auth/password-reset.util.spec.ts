process.env.PASSWORD_RESET_SECRET = 'secreto-de-prueba-para-reset-0123456789';

import { hashToken } from '../../common/utils/token.util';
import {
  FORGOT_PASSWORD_MESSAGE,
  INVALID_CODE_MESSAGE,
  INVALID_TOKEN_MESSAGE,
  RESET_CODE_MAX_ATTEMPTS,
  RESET_CODE_TTL_MS,
  RESET_TOKEN_TTL_MS,
  generateResetCode,
  generateResetToken,
  hashResetCode,
  hashResetToken,
  resetCodeMatches,
} from './password-reset.util';

describe('password-reset.util', () => {
  it('genera un código de 6 dígitos', () => {
    for (let i = 0; i < 25; i += 1) {
      expect(generateResetCode()).toMatch(/^\d{6}$/);
    }
  });

  it('hashea con HMAC y compara en tiempo constante', () => {
    const stored = hashResetCode('123456');

    expect(stored).toHaveLength(64);
    expect(hashResetCode('123456')).toBe(stored);
    expect(resetCodeMatches('123456', stored)).toBe(true);
    expect(resetCodeMatches('654321', stored)).toBe(false);
  });

  it('genera token de 43 caracteres base64url', () => {
    const token = generateResetToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashResetToken(token)).toBe(hashToken(token));
  });

  it('expone constantes y mensajes contractuales', () => {
    expect(RESET_CODE_TTL_MS).toBe(600000);
    expect(RESET_CODE_MAX_ATTEMPTS).toBe(5);
    expect(RESET_TOKEN_TTL_MS).toBe(900000);
    expect(INVALID_CODE_MESSAGE).toBe('Código inválido o expirado.');
    expect(INVALID_TOKEN_MESSAGE).toBe('Enlace inválido o expirado.');
    expect(FORGOT_PASSWORD_MESSAGE).toBe(
      'Si el correo está registrado, recibirás un código de recuperación.',
    );
  });
});
