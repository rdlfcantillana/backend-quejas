import type { ComplaintListParams, ComplaintStatus, Role } from '../types';

const ALL_STATUSES: ComplaintStatus[] = ['PENDIENTE', 'EN_PROCESO', 'REALIZADO'];

const QUERY_FIELDS: (keyof ComplaintListParams)[] = [
  'page',
  'limit',
  'status',
  'typeId',
  'assignedToId',
  'q',
  'from',
  'to',
  'sort',
  'order',
];

export function allowedStatusTransitions(
  status: ComplaintStatus,
  role: Role | null | undefined,
  isAssignedSe: boolean,
): ComplaintStatus[] {
  if (role === 'ADMIN') {
    return ALL_STATUSES.filter((candidate) => candidate !== status);
  }

  if (role === 'SE' && isAssignedSe) {
    switch (status) {
      case 'PENDIENTE':
        return ['EN_PROCESO'];
      case 'EN_PROCESO':
        return ['REALIZADO'];
      case 'REALIZADO':
      default:
        return [];
    }
  }

  return [];
}

export function canRespond(
  _status: ComplaintStatus,
  role: Role | null | undefined,
  isAssignedSe: boolean,
): boolean {
  if (role === 'ADMIN') return true;
  return role === 'SE' && isAssignedSe;
}

export function canUnassign(status: ComplaintStatus): boolean {
  return status === 'PENDIENTE' || status === 'EN_PROCESO';
}

export function buildComplaintsQuery(params: ComplaintListParams): string {
  const search = new URLSearchParams();

  for (const field of QUERY_FIELDS) {
    const raw = params[field];
    if (raw === undefined || raw === null) continue;
    const value = field === 'q' ? String(raw).trim() : String(raw);
    if (value === '') continue;
    search.set(field, value);
  }

  const query = search.toString();
  return query ? `?${query}` : '';
}

const DATE_INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Convierte los valores `YYYY-MM-DD` de los inputs date en ISO con inicio y
 * fin del día local, que es lo que espera el backend (`@IsISO8601`) y evita
 * que `to` deje fuera las quejas creadas ese mismo día.
 */
export function dateRangeParams(
  from?: string | null,
  to?: string | null,
): { from?: string; to?: string } {
  const result: { from?: string; to?: string } = {};

  const parse = (value?: string | null): [number, number, number] | null => {
    if (!value) return null;
    const match = DATE_INPUT_RE.exec(value.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const probe = new Date(year, month - 1, day);
    if (
      probe.getFullYear() !== year ||
      probe.getMonth() !== month - 1 ||
      probe.getDate() !== day
    ) {
      return null;
    }
    return [year, month, day];
  };

  const fromParts = parse(from);
  if (fromParts) {
    const [year, month, day] = fromParts;
    result.from = new Date(year, month - 1, day, 0, 0, 0, 0).toISOString();
  }

  const toParts = parse(to);
  if (toParts) {
    const [year, month, day] = toParts;
    result.to = new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();
  }

  return result;
}

/** Nombre local del CSV exportado: `quejas-YYYYMMDD.csv`. */
export function exportFilename(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `quejas-${year}${month}${day}.csv`;
}

export const EXPORT_FILTER_FIELDS: (keyof ComplaintListParams)[] = [
  'status',
  'typeId',
  'assignedToId',
  'q',
  'from',
  'to',
];

/** Solo filtros con valor, para enviar a `/complaints/export`. */
export function buildExportParams(
  params: ComplaintListParams,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const field of EXPORT_FILTER_FIELDS) {
    const raw = params[field];
    if (raw === undefined || raw === null) continue;
    const value = field === 'q' ? String(raw).trim() : String(raw);
    if (value === '') continue;
    result[field] = value;
  }
  return result;
}
