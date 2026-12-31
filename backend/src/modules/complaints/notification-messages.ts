import type { ComplaintStatus } from '../../../generated/client';

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  PENDIENTE: 'Pendiente',
  EN_PROCESO: 'En proceso',
  REALIZADO: 'Realizado',
  ANULADA: 'Anulada',
};

export const NOTIFICATION_MESSAGES = {
  assignedToSe: 'Se te asignó una nueva queja.',
  unassignedFromSe: 'Se te desasignó una queja.',
  responseAdded: 'Se agregó una respuesta a tu queja.',
  reopenedByCitizen: 'El ciudadano reabrió la queja.',
  newCitizenMessage: 'Nuevo mensaje del ciudadano en la queja.',
  statusChanged(status: ComplaintStatus): string {
    return 'Tu queja cambió a estado ' + STATUS_LABELS[status] + '.';
  },
  newComplaint(typeName: string): string {
    return `Nueva queja recibida: ${typeName}.`;
  },
  duplicated: 'Tu queja se marcó como duplicada de otra.',
  cancelledForCitizen(reasonLabel: string): string {
    return `Tu queja fue anulada: ${reasonLabel}.`;
  },
  cancelledForAssignee(reasonLabel: string): string {
    return `La queja asignada fue anulada: ${reasonLabel}.`;
  },
};
