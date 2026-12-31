const TECHNICAL_PATTERN = /(Exception|Too Many Requests|ECONNREFUSED|ENOTFOUND|Network Error)/i;

export const OPEN_COMPLAINTS_CODE = 'USER_HAS_OPEN_COMPLAINTS';
export const PASSWORD_CHANGE_REQUIRED_CODE = 'PASSWORD_CHANGE_REQUIRED';

export interface ApiFieldError {
  field: string;
  message: string;
}

interface ApiErrorEnvelope {
  success?: unknown;
  message?: unknown;
  code?: unknown;
  details?: unknown;
  fields?: unknown;
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
    fields?: unknown;
  };
}

function readEnvelope(err: unknown): ApiErrorEnvelope | null {
  const candidate = err as
    | { response?: { data?: ApiErrorEnvelope }; error?: ApiErrorEnvelope['error'] }
    | null
    | undefined;

  const data = candidate?.response?.data;
  if (data && typeof data === 'object') return data;

  const directError = candidate?.error;
  if (directError && typeof directError === 'object') {
    return { error: directError };
  }

  return null;
}

function readServerMessage(envelope: ApiErrorEnvelope | null): string | null {
  const raw = envelope?.error?.message ?? envelope?.message;
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null;
}

export function getErrorCode(err: unknown): string | null {
  const envelope = readEnvelope(err);
  const code = envelope?.error?.code ?? envelope?.code;
  return typeof code === 'string' && code.trim() !== '' ? code : null;
}

export function getFieldErrors(err: unknown): ApiFieldError[] {
  const envelope = readEnvelope(err);
  const fields = envelope?.error?.fields ?? envelope?.fields;

  if (!Array.isArray(fields)) return [];

  return fields.filter(
    (item): item is ApiFieldError =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as ApiFieldError).field === 'string' &&
      typeof (item as ApiFieldError).message === 'string',
  );
}

export function getErrorDetails<T>(err: unknown): T | null {
  const envelope = readEnvelope(err);
  const details = envelope?.error?.details ?? envelope?.details;
  if (details === undefined || details === null) return null;
  return details as T;
}

export function getErrorMessage(err: unknown): string {
  const error = err as
    | { response?: { status?: number; data?: ApiErrorEnvelope }; message?: unknown }
    | null
    | undefined;
  const status =
    typeof error?.response?.status === 'number' ? error.response.status : undefined;
  const raw = readServerMessage(readEnvelope(err));
  const serverMessage = raw && !TECHNICAL_PATTERN.test(raw) ? raw : '';

  if (status !== undefined && status >= 500) {
    return 'Algo falló en el servidor. Inténtalo de nuevo en unos segundos.';
  }

  if (status === 429) {
    return (
      serverMessage ||
      'Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.'
    );
  }

  if (serverMessage) return serverMessage;

  if (status === 401) return 'Credenciales inválidas.';
  if (status === 403) return 'No tienes permiso para hacer esta acción.';
  if (status === 404) return 'No encontramos lo que buscabas.';

  if (!error?.response) {
    return 'No se pudo conectar con el servidor. Revisa tu conexión.';
  }

  return 'No pudimos completar la operación. Inténtalo de nuevo.';
}
