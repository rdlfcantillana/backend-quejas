import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getErrorMessage,
  getErrorCode,
  getFieldErrors,
  getErrorDetails,
  OPEN_COMPLAINTS_CODE,
} from '../src/lib/apiError.ts';

interface MockApiError {
  response: { status: number; data: unknown };
}

function apiError(status: number, data: unknown): MockApiError {
  return { response: { status, data } };
}

test('403 usa el mensaje legible del envelope y conserva el código', () => {
  const err = apiError(403, {
    success: false,
    message: 'Solo personal autorizado',
    error: { code: 'FORBIDDEN' },
  });
  assert.equal(getErrorMessage(err), 'Solo personal autorizado');
  assert.equal(getErrorCode(err), 'FORBIDDEN');
});

test('500 oculta el mensaje técnico del servidor', () => {
  const err = apiError(500, {
    success: false,
    message: 'TypeError: x is not a function',
    error: { code: 'INTERNAL_ERROR' },
  });
  assert.equal(
    getErrorMessage(err),
    'Algo falló en el servidor. Inténtalo de nuevo en unos segundos.',
  );
});

test('429 con mensaje técnico usa el fallback de intentos', () => {
  const err = apiError(429, {
    success: false,
    message: 'ThrottlerException: Too Many Requests',
    error: { code: 'RATE_LIMITED' },
  });
  assert.equal(
    getErrorMessage(err),
    'Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.',
  );
});

test('error sin response muestra el mensaje de conexión', () => {
  assert.equal(
    getErrorMessage({ message: 'Network Error' }),
    'No se pudo conectar con el servidor. Revisa tu conexión.',
  );
});

test('getFieldErrors devuelve el array de errores por campo', () => {
  const fields = [{ field: 'email', message: 'Email inválido', code: 'isEmail' }];
  const err = apiError(400, {
    success: false,
    message: 'Error de validación',
    error: { code: 'VALIDATION_ERROR', fields },
  });
  assert.deepEqual(getFieldErrors(err), fields);
});

test('getErrorDetails devuelve details del envelope', () => {
  const err = apiError(409, {
    success: false,
    message: 'Este agente tiene quejas abiertas asignadas.',
    error: { code: OPEN_COMPLAINTS_CODE, details: { count: 3 } },
  });
  assert.deepEqual(getErrorDetails(err), { count: 3 });
  assert.deepEqual(
    getErrorDetails({ error: { code: OPEN_COMPLAINTS_CODE, details: { count: 3 } } }),
    { count: 3 },
  );
});
