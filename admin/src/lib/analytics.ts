/** Promedio de resolución en horas: `—` si null, `X.X h` si hay dato. */
export function formatResolutionHours(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${value.toFixed(1)} h`;
}

/** Calificación promedio: `X.X / 5 (N)` o `—` si aún no hay calificadas. */
export function formatAverageRating(
  average?: number | null,
  total?: number | null,
): string {
  const rated = total ?? 0;
  if (average === null || average === undefined || Number.isNaN(average)) {
    return '—';
  }
  return `${average.toFixed(1)} / 5 (${rated})`;
}

/** Porcentaje de la barra (0..100) relativo al máximo del conjunto. */
export function barPercent(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  const percent = (value / max) * 100;
  return Math.max(0, Math.min(100, percent));
}

/** Fecha corta `YYYY-MM-DD` -> `DD/MM` para etiquetas de series. */
export function shortDateLabel(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  return `${match[3]}/${match[2]}`;
}
