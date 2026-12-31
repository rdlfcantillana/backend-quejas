import { z } from 'zod';

/**
 * Zod v4 compila los esquemas con `new Function` (JIT) por defecto, y el CSP
 * de la app (`script-src 'self' 'sha256-…'`, sin `'unsafe-eval'`) bloquea
 * `eval`. Con `jitless` valida igual, sin compilar, y el login no revienta en
 * navegadores que aplican el CSP de forma estricta.
 */
z.config({ jitless: true });

export { z };
