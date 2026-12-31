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
