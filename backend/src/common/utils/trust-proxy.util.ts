/**
 * Interpreta `TRUST_PROXY` para `app.set('trust proxy', ...)`.
 *
 * - Sin definir o vacío: 1 (un proxy delante).
 * - `false` o `0`: false (API expuesta directo, no confiar en X-Forwarded-For).
 * - Entero positivo: número de saltos confiables (2 = proxy TLS + nginx).
 * - `true`: confiar en toda la cadena (solo entornos controlados).
 * - Cualquier otro valor: 1, sin romper el arranque.
 */
export function parseTrustProxy(raw: string | undefined): number | boolean {
  if (raw === undefined) return 1;
  const value = raw.trim().toLowerCase();
  if (value === '') return 1;
  if (value === 'false' || value === '0') return false;
  if (value === 'true') return true;
  if (/^[1-9]\d*$/.test(value)) return Number(value);
  return 1;
}
