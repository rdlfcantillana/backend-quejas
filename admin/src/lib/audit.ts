import type { AuditListParams } from '../types';

export const AUDIT_ENTITY_TYPES = [
  'Complaint',
  'User',
  'ComplaintType',
  'ResponseTemplate',
  'Setting',
] as const;

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  Complaint: 'Queja',
  User: 'Usuario',
  ComplaintType: 'Tipo de queja',
  ResponseTemplate: 'Plantilla',
  Setting: 'Ajuste',
};

export const AUDIT_ENTITY_OPTIONS = AUDIT_ENTITY_TYPES.map((value) => ({
  value,
  label: `${AUDIT_ENTITY_LABELS[value]} (${value})`,
}));

export function auditEntityLabel(entityType?: string | null): string {
  if (!entityType) return '—';
  return AUDIT_ENTITY_LABELS[entityType] ?? entityType;
}

export function shortId(id?: string | null): string {
  if (!id) return '—';
  return id.length > 8 ? id.slice(0, 8) : id;
}

export function auditDetailsSummary(
  details?: Record<string, unknown> | null,
  maxLength = 80,
): string {
  if (!details) return '—';
  let serialized: string;
  try {
    serialized = JSON.stringify(details);
  } catch {
    return '—';
  }
  if (!serialized || serialized === '{}') return '—';
  if (serialized.length <= maxLength) return serialized;
  return `${serialized.slice(0, Math.max(0, maxLength))}…`;
}

export function buildAuditQuery(params: AuditListParams): string {
  const fields: (keyof AuditListParams)[] = [
    'page',
    'limit',
    'actorId',
    'action',
    'entityType',
    'from',
    'to',
  ];
  const search = new URLSearchParams();
  for (const field of fields) {
    const raw = params[field];
    if (raw === undefined || raw === null) continue;
    const value = field === 'action' ? String(raw).trim() : String(raw);
    if (value === '') continue;
    search.set(field, value);
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}
