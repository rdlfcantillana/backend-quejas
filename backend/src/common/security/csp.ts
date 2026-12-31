import type { HelmetOptions } from 'helmet';

/** Directivas de CSP que acepta helmet. */
export type CspDirectives = NonNullable<
  Extract<HelmetOptions['contentSecurityPolicy'], object>['directives']
>;

/**
 * `true` solo cuando la app se sirve de verdad por HTTPS.
 *
 * Safari no ignora `upgrade-insecure-requests` (Chromium sí): si la cabecera se
 * emite con el backend en HTTP, WebKit pide `/assets/*` y `manifest.json` por
 * HTTPS contra un servidor HTTP y la app queda en blanco.
 */
export function servesHttps(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    env.NODE_ENV === 'production' ||
    (env.FRONTEND_URL ?? '').startsWith('https://')
  );
}

/**
 * Directivas de CSP para helmet. Se mantiene el `scriptSrc` propio, `img-src`
 * admite `data:` y `blob:` porque las vistas previas descargan archivos
 * autenticados y los muestran como objeto local, `https:` para los tiles del
 * mapa OSM servidos por el admin, y `frame-ancestors 'none'` impide que
 * cualquier respuesta del API se incruste en un iframe. Además se omite
 * `upgrade-insecure-requests` cuando la app no se sirve por HTTPS: no es
 * apagar el CSP, es no exigir HTTPS sobre HTTP.
 */
export function buildCspDirectives(
  env: NodeJS.ProcessEnv = process.env,
): CspDirectives {
  return {
    scriptSrc: [
      "'self'",
      "'sha256-y0kIh27H64hF/+757vKoTzsJfeUvDOZRYEWQCHcKQks='",
    ],
    imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
    frameAncestors: ["'none'"],
    upgradeInsecureRequests: servesHttps(env) ? [] : null,
  };
}
