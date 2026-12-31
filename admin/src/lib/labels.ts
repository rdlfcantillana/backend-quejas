import type { ComplaintStatus, EmployeeRole, Role } from '../types';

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
};

export const STATUS_ORDER: ComplaintStatus[] = [
  'PENDIENTE',
  'EN_PROCESO',
  'REALIZADO',
];

export const EMPLOYEE_ROLE_OPTIONS: { value: EmployeeRole; label: string }[] = [
  { value: 'ADMIN', label: ROLE_LABELS.ADMIN },
  { value: 'SUPPORT', label: ROLE_LABELS.SUPPORT },
  { value: 'SE', label: ROLE_LABELS.SE },
];

export function statusBadgeTone(
  status: ComplaintStatus,
): 'warning' | 'info' | 'success' {
  switch (status) {
    case 'PENDIENTE':
      return 'warning';
    case 'EN_PROCESO':
      return 'info';
    case 'REALIZADO':
      return 'success';
    default:
      return 'info';
  }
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
  'complaint.message': 'Mensaje del ciudadano',
  'complaint.rating': 'Calificación del ciudadano',
  'complaint.delete': 'Queja eliminada',
};

export function historyActionLabel(action?: string | null): string {
  if (!action) return '';
  return HISTORY_ACTION_LABELS[action] ?? action;
}
