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
