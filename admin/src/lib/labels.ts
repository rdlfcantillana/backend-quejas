import type {
  CancelReason,
  ComplaintStatus,
  EmployeeRole,
  Priority,
  Role,
} from '../types';

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrador',
  SUPPORT: 'Soporte',
  SE: 'Agente SE',
  CIUDADANO: 'Ciudadano',
};

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  PENDIENTE: 'Pendiente',
  EN_PROCESO: 'En proceso',
  REALIZADO: 'Realizado',
  ANULADA: 'Anulada',
};

export const STATUS_ORDER: ComplaintStatus[] = [
  'PENDIENTE',
  'EN_PROCESO',
  'REALIZADO',
  'ANULADA',
];

export const CANCEL_REASON_LABELS: Record<CancelReason, string> = {
  DUPLICADA: 'Duplicada',
  NO_PROCEDE: 'No procede',
  FUERA_DE_ALCANCE: 'Fuera de alcance',
  RETIRADA_POR_CIUDADANO: 'Retirada por el ciudadano',
  OTRO: 'Otro',
};

export const CANCEL_REASON_ORDER: CancelReason[] = [
  'DUPLICADA',
  'NO_PROCEDE',
  'FUERA_DE_ALCANCE',
  'RETIRADA_POR_CIUDADANO',
  'OTRO',
];

export function cancelReasonLabel(reason?: string | null): string {
  if (!reason || !(reason in CANCEL_REASON_LABELS)) return '—';
  return CANCEL_REASON_LABELS[reason as CancelReason];
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  BAJA: 'Baja',
  MEDIA: 'Media',
  ALTA: 'Alta',
};

export const PRIORITY_ORDER: Priority[] = ['BAJA', 'MEDIA', 'ALTA'];

export type PriorityBadgeTone = 'danger' | 'warning' | 'neutral';

export const PRIORITY_TONES: Record<Priority, PriorityBadgeTone> = {
  ALTA: 'danger',
  MEDIA: 'warning',
  BAJA: 'neutral',
};

export const EMPLOYEE_ROLE_OPTIONS: { value: EmployeeRole; label: string }[] = [
  { value: 'ADMIN', label: ROLE_LABELS.ADMIN },
  { value: 'SUPPORT', label: ROLE_LABELS.SUPPORT },
  { value: 'SE', label: ROLE_LABELS.SE },
];

export function statusBadgeTone(
  status: ComplaintStatus,
): 'warning' | 'info' | 'success' | 'neutral' {
  switch (status) {
    case 'PENDIENTE':
      return 'warning';
    case 'EN_PROCESO':
      return 'info';
    case 'REALIZADO':
      return 'success';
    case 'ANULADA':
      return 'neutral';
    default:
      return 'info';
  }
}

export function priorityLabel(priority?: string | null): string {
  if (!priority || !(priority in PRIORITY_LABELS)) return '—';
  return PRIORITY_LABELS[priority as Priority];
}

export function priorityBadgeTone(priority?: string | null): PriorityBadgeTone {
  if (!priority || !(priority in PRIORITY_TONES)) return 'neutral';
  return PRIORITY_TONES[priority as Priority];
}

export function roleLabel(role?: string | null): string {
  if (!role || !(role in ROLE_LABELS)) return '—';
  return ROLE_LABELS[role as Role];
}

export function statusLabel(status?: string | null): string {
  if (!status || !(status in STATUS_LABELS)) return '—';
  return STATUS_LABELS[status as ComplaintStatus];
}

export const HISTORY_ACTION_LABELS: Record<string, string> = {
  'complaint.status': 'Estado cambiado',
  'complaint.assign': 'Asignada a un agente',
  'complaint.unassign': 'Desasignada',
  'complaint.response': 'Respuesta enviada',
  'complaint.reopen': 'Reabierta por el ciudadano',
  'complaint.cancel': 'Anulada',
  'complaint.message': 'Mensaje del ciudadano',
  'complaint.rating': 'Calificación del ciudadano',
  'complaint.delete': 'Queja eliminada',
  'complaint.edit': 'Queja editada',
  'complaint.duplicate': 'Marcada como duplicada',
  'user.create': 'Usuario creado',
  'user.update': 'Usuario actualizado',
  'user.delete': 'Usuario eliminado',
  'user.restore': 'Usuario restaurado',
  'user.revoke_sessions': 'Sesiones cerradas',
  'user.force_password_change': 'Cambio de contraseña forzado',
  'settings.update': 'Ajustes actualizados',
  created: 'Tipo de queja creado',
  updated: 'Tipo de queja actualizado',
  deleted: 'Tipo de queja eliminado',
};

export function historyActionLabel(action?: string | null): string {
  if (!action) return '';
  return HISTORY_ACTION_LABELS[action] ?? action;
}

export function auditActionLabel(action?: string | null): string {
  return historyActionLabel(action);
}
