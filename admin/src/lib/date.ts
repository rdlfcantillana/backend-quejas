const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
};

function parseDate(iso?: string | null): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(iso?: string | null): string {
  const date = parseDate(iso);
  if (!date) return '';
  return date.toLocaleDateString('es-MX', DATE_FORMAT);
}

export function formatDateTime(iso?: string | null): string {
  const date = parseDate(iso);
  if (!date) return '';
  return date.toLocaleString('es-MX', {
    ...DATE_FORMAT,
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toDateInputValue(iso?: string | null): string {
  const date = parseDate(iso);
  if (!date) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Tiempo transcurrido desde una fecha ISO: "hace 5 min", "hace 2 h",
 * "hace 1 día". Vacío si la fecha no es válida.
 */
export function formatElapsedSince(
  iso?: string | null,
  now: number = Date.now(),
): string {
  const date = parseDate(iso);
  if (!date) return '';
  const diff = Math.max(0, now - date.getTime());
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'hace menos de 1 min';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'hace 1 día' : `hace ${days} días`;
}

/** Etiqueta relativa para `UpdatedAgo`: "Actualizado hace X". */
export function formatUpdatedAgo(
  timestamp?: number | null,
  now: number = Date.now(),
): string {
  if (!timestamp || !Number.isFinite(timestamp)) return '';
  const diff = Math.max(0, now - timestamp);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'Actualizado hace menos de 1 min';
  if (minutes < 60) return `Actualizado hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Actualizado hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1
    ? 'Actualizado hace 1 día'
    : `Actualizado hace ${days} días`;
}
