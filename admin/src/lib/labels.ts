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
