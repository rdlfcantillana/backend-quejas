import type { ComplaintStatus, Priority } from '../../../generated/client';

export const SLA_HOURS: Record<Priority, number> = {
  ALTA: 24,
  MEDIA: 72,
  BAJA: 168,
};

export const PRIORITIES: Priority[] = ['BAJA', 'MEDIA', 'ALTA'];

export function computeDueAt(
  priority: Priority,
  from: Date = new Date(),
): Date {
  return new Date(from.getTime() + SLA_HOURS[priority] * 60 * 60 * 1000);
}

export function isOverdue(
  dueAt: Date | null | undefined,
  status: ComplaintStatus,
  deletedAt: Date | null = null,
  now: Date = new Date(),
): boolean {
  return (
    dueAt !== null &&
    dueAt !== undefined &&
    deletedAt === null &&
    status !== 'REALIZADO' &&
    dueAt.getTime() < now.getTime()
  );
}
