/**
 * Escapa los comodines de SQL LIKE (`%`, `_`) y el carácter de escape (`\`)
 * para que una búsqueda libre trate esos caracteres como literales.
 */
export function escapeLike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}
