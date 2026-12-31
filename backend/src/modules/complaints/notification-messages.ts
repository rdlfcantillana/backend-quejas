import type { ComplaintStatus } from '../../../generated/client';

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  PENDIENTE: 'Pendiente',
  EN_PROCESO: 'En proceso',
  REALIZADO: 'Realizado',
};

export const NOTIFICATION_MESSAGES = {
  assignedToSe: 'Se te asignó una nueva queja.',
  unassignedFromSe: 'Se te desasignó una queja.',
  responseAdded: 'Se agregó una respuesta a tu queja.',
  statusChanged(status: ComplaintStatus): string {
    return 'Tu queja cambió a estado ' + STATUS_LABELS[status] + '.';
  },
};
