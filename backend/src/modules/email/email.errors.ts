/**
 * Traducción de los errores de nodemailer a mensajes accionables en español.
 * La respuesta del servidor SMTP y las credenciales nunca salen al cliente.
 */
export type EmailFailureCode =
  | 'SMTP_NOT_CONFIGURED'
  | 'SMTP_AUTH_FAILED'
  | 'SMTP_CONNECTION_FAILED'
  | 'SMTP_ENVELOPE_REJECTED'
  | 'SMTP_TLS_INVALID'
  | 'SMTP_SEND_FAILED';

export interface EmailFailure {
  code: EmailFailureCode;
  message: string;
}

/** La petición de prueba no debe colgarse esperando al servidor. */
export const SMTP_TIMEOUT_MS = 15_000;

const MESSAGES: Record<EmailFailureCode, string> = {
  SMTP_NOT_CONFIGURED:
    'No hay SMTP configurado: define SMTP_HOST (y SMTP_USER/SMTP_PASS si tu servidor los exige).',
  SMTP_AUTH_FAILED: 'El servidor rechazó el usuario o la contraseña.',
  SMTP_CONNECTION_FAILED:
    'No se pudo conectar al servidor SMTP. Revisa host y puerto.',
  SMTP_ENVELOPE_REJECTED:
    'El servidor rechazó el remitente o el destinatario. Revisa MAIL_FROM.',
  SMTP_TLS_INVALID: 'El certificado TLS del servidor no es válido.',
  SMTP_SEND_FAILED: 'No se pudo enviar el correo. Revisa la configuración.',
};

const CONNECTION_CODES = new Set([
  'ECONNECTION',
  'ESOCKET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'ECONNREFUSED',
  'EHOSTUNREACH',
]);

export function smtpFailure(code: EmailFailureCode): EmailFailure {
  return { code, message: MESSAGES[code] };
}

function errorCode(error: unknown): string | undefined {
  if (error === null || typeof error !== 'object') return undefined;
  const candidate = (error as { code?: unknown }).code;
  return typeof candidate === 'string' ? candidate : undefined;
}

export function translateSmtpError(error: unknown): EmailFailure {
  const code = errorCode(error);

  if (!code) return smtpFailure('SMTP_SEND_FAILED');
  if (code === 'EAUTH') return smtpFailure('SMTP_AUTH_FAILED');
  if (code === 'EENVELOPE') return smtpFailure('SMTP_ENVELOPE_REJECTED');
  if (CONNECTION_CODES.has(code)) return smtpFailure('SMTP_CONNECTION_FAILED');
  if (code.startsWith('CERT_') || code === 'DEPTH_ZERO_SELF_SIGNED_CERT') {
    return smtpFailure('SMTP_TLS_INVALID');
  }

  return smtpFailure('SMTP_SEND_FAILED');
}

/**
 * Corta una operación SMTP que no responde. El error sintético lleva
 * `ETIMEDOUT` para que `translateSmtpError` lo presente como fallo de conexión.
 */
export function withTimeout<T>(
  operation: Promise<T>,
  ms: number = SMTP_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`La operación SMTP excedió ${ms} ms`);
      (error as NodeJS.ErrnoException).code = 'ETIMEDOUT';
      reject(error);
    }, ms);
  });

  operation.catch(() => undefined);

  return Promise.race([operation, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}
