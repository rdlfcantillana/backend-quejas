/**
 * Lectura y presentación de la configuración SMTP. Se resuelve desde
 * `process.env` en cada llamada (nunca se cachea) para que un test pueda
 * simular distintos escenarios sin tocar instancias ya creadas.
 */
export interface EmailRuntimeConfig {
  host: string | null;
  port: number | null;
  secure: boolean;
  user: string | null;
  pass: string | null;
  /** Dirección (o `Nombre <dirección>`) que firma los correos. */
  from: string;
  fromName: string;
  configured: boolean;
}

const DEFAULT_FROM = 'no-reply@quejas.local';
const DEFAULT_FROM_NAME = 'Línea de Quejas';
const DEFAULT_PORT = 587;

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function resolvePort(raw: string | null, hasHost: boolean): number | null {
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) return parsed;
  return hasHost ? DEFAULT_PORT : null;
}

export function resolveEmailConfig(
  env: NodeJS.ProcessEnv = process.env,
): EmailRuntimeConfig {
  const host = clean(env.SMTP_HOST);
  const user = clean(env.SMTP_USER);
  const pass = clean(env.SMTP_PASS);
  const port = resolvePort(clean(env.SMTP_PORT), Boolean(host));
  // mailpit (local) no exige autenticación: un host sin usuario ni contraseña
  // es un transporte válido. Con credenciales a medias no se intenta enviar.
  const hasAnyCredential = user !== null || pass !== null;
  const credentialsComplete = user !== null && pass !== null;

  return {
    host,
    port,
    secure: env.SMTP_SECURE === 'true',
    user,
    pass,
    from: clean(env.MAIL_FROM) ?? user ?? DEFAULT_FROM,
    fromName: clean(env.MAIL_FROM_NAME) ?? DEFAULT_FROM_NAME,
    configured: Boolean(host) && (!hasAnyCredential || credentialsComplete),
  };
}

/**
 * `doctor@clinicademo.com` -> `dr***@clinicademo.com`. Nunca se expone el
 * usuario completo: con el dominio basta para reconocer la cuenta.
 */
export function maskEmail(address: string): string {
  const at = address.lastIndexOf('@');
  if (at <= 0) return '***';
  const local = address.slice(0, at);
  const domain = address.slice(at + 1);
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * Si el host trae credenciales embebidas (`user:pass@smtp.x.com`) se corta
 * todo lo anterior a la arroba. Un host normal se devuelve tal cual.
 */
export function maskHost(host: string | null): string | null {
  if (!host) return null;
  const at = host.lastIndexOf('@');
  return at >= 0 ? host.slice(at + 1) : host;
}
