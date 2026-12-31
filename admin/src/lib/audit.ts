import type { AuditListParams } from '../types';
import { cancelReasonLabel, priorityLabel, roleLabel, statusLabel } from './labels.ts';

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

const EDIT_FIELD_LABELS: Record<string, string> = {
  description: 'descripción',
  typeId: 'tipo',
  priority: 'prioridad',
};

const USER_FIELD_LABELS: Record<string, string> = {
  name: 'nombre',
  lastname: 'apellido',
  email: 'correo',
  role: 'rol',
  isActive: 'activo',
};

const SETTINGS_FIELD_LABELS: Record<string, string> = {
  orgName: 'Nombre',
  supportEmail: 'Correo de soporte',
};

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function mappedFields(fields: string[], labels: Record<string, string>): string {
  return fields
    .map((field) => labels[field] ?? field)
    .filter((field) => field.trim() !== '')
    .join(', ');
}

function formatPrimitive(value: string | number | boolean): string {
  if (typeof value === 'boolean') return value ? 'sí' : 'no';
  return String(value);
}

function isPrimitive(value: unknown): value is string | number | boolean {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function describeFallback(details: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(details)) {
    if (key.endsWith('Id')) continue;
    if (isPrimitive(value)) {
      parts.push(`${key}: ${formatPrimitive(value)}`);
    } else if (Array.isArray(value) && value.every(isPrimitive)) {
      parts.push(`${key}: ${value.map(formatPrimitive).join(', ')}`);
    }
  }
  return parts.join(' · ');
}

export function auditDescription(
  action: string | null | undefined,
  details: Record<string, unknown> | null | undefined,
): string {
  if (!action) return '';
  const data = details ?? {};

  switch (action) {
    case 'complaint.status':
    case 'complaint.reopen': {
      const from = asText(data.from);
      const to = asText(data.to);
      if (from && to) return `${statusLabel(from)} → ${statusLabel(to)}`;
      if (to) return `Estado: ${statusLabel(to)}`;
      if (from) return `Estado: ${statusLabel(from)}`;
      return '';
    }
    case 'complaint.cancel': {
      const reason = asText(data.reason);
      if (!reason) return 'Anulada';
      return `Anulada: ${cancelReasonLabel(reason)}`;
    }
    case 'complaint.rating': {
      const rating = data.rating;
      if (typeof rating !== 'number' || !Number.isFinite(rating)) return '';
      return `Calificación: ${rating}/5`;
    }
    case 'complaint.edit': {
      const parts: string[] = [];
      const fields = mappedFields(
        asStringList(data.fields),
        EDIT_FIELD_LABELS,
      );
      if (fields) parts.push(`Campos: ${fields}`);
      const fromPriority = asText(data.fromPriority);
      const toPriority = asText(data.toPriority);
      if (fromPriority && toPriority) {
        parts.push(
          `Prioridad: ${priorityLabel(fromPriority)} → ${priorityLabel(toPriority)}`,
        );
      }
      return parts.join(' · ');
    }
    case 'complaint.duplicate': {
      const duplicateOfId = asText(data.duplicateOfId);
      if (duplicateOfId) return `Duplicada de la queja ${shortId(duplicateOfId)}`;
      return 'Duplicada de otra queja';
    }
    case 'complaint.assign':
      return 'Asignada a un agente';
    case 'complaint.unassign':
      return 'Desasignada';
    case 'complaint.response':
      return 'Respuesta enviada';
    case 'complaint.message':
      return 'Mensaje del ciudadano';
    case 'complaint.delete':
      return 'Queja eliminada';
    case 'user.create': {
      const role = asText(data.role);
      if (!role) return 'Empleado creado';
      return `Empleado creado (rol: ${roleLabel(role)})`;
    }
    case 'user.update': {
      const fields = mappedFields(asStringList(data.fields), USER_FIELD_LABELS);
      return fields ? `Campos: ${fields}` : '';
    }
    case 'user.delete':
      return 'Usuario eliminado';
    case 'user.restore':
      return 'Cuenta restaurada';
    case 'user.revoke_sessions':
      return 'Sesiones cerradas';
    case 'user.force_password_change':
      return 'Cambio de contraseña forzado';
    case 'settings.update': {
      const parts: string[] = [];
      for (const [key, label] of Object.entries(SETTINGS_FIELD_LABELS)) {
        const value = asText(data[key]);
        if (value) parts.push(`${label}: ${value}`);
      }
      return parts.join(' · ');
    }
    default:
      return describeFallback(data);
  }
}

export function auditDetailsJson(
  details: Record<string, unknown> | null | undefined,
): string {
  if (!details) return '';
  try {
    return JSON.stringify(details, null, 2);
  } catch {
    return '';
  }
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
