import type {
  ComplaintListParams,
  ComplaintStatus,
  Role,
  SeWorkloadAgent,
} from '../types';

export interface HistoryEntryLike {
  action: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

/** Etiqueta de la acción primaria de estado según el siguiente estado. */
export function transitionLabel(next: ComplaintStatus): string {
  if (next === 'EN_PROCESO') return 'Iniciar atención';
  if (next === 'REALIZADO') return 'Marcar como realizada';
  return statusLabelFallback(next);
}

function statusLabelFallback(status: ComplaintStatus): string {
  switch (status) {
    case 'PENDIENTE':
      return 'Pendiente';
    case 'EN_PROCESO':
      return 'En proceso';
    case 'REALIZADO':
      return 'Realizado';
    case 'ANULADA':
      return 'Anulada';
    default:
      return '';
  }
}

/** Carga abierta de un agente SE: PENDIENTE + EN_PROCESO. */
export function openWorkload(counts: Partial<Record<ComplaintStatus, number>>): number {
  return (counts.PENDIENTE ?? 0) + (counts.EN_PROCESO ?? 0);
}

/** Texto de carga abierta con concordancia: "1 abierta" / "3 abiertas". */
export function formatOpenWorkload(count: number): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return safe === 1 ? '1 abierta' : `${safe} abiertas`;
}

function entryDetails(entry: HistoryEntryLike): Record<string, unknown> | null {
  const details = entry.details;
  return details && typeof details === 'object' ? details : null;
}

function entryTimestamp(entry: HistoryEntryLike): number {
  const time = Date.parse(entry.createdAt);
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Momento en que la queja entró al estado indicado según el historial
 * (`complaint.status` o `complaint.reopen` con `details.to === status`).
 * Si hay varias entradas, devuelve la más reciente.
 */
export function statusEnteredAt(
  history: readonly HistoryEntryLike[] | null | undefined,
  status: ComplaintStatus,
): string | null {
  if (!history || history.length === 0) return null;
  let latest: HistoryEntryLike | null = null;
  for (const entry of history) {
    if (entry.action !== 'complaint.status' && entry.action !== 'complaint.reopen') {
      continue;
    }
    const details = entryDetails(entry);
    if (!details || details.to !== status) continue;
    if (!latest || entryTimestamp(entry) >= entryTimestamp(latest)) latest = entry;
  }
  return latest ? latest.createdAt : null;
}

/**
 * Momento de la asignación vigente: última entrada `complaint.assign`
 * dirigida al agente actual, siempre que no exista una desasignación
 * posterior. Devuelve `null` si no se puede determinar.
 */
export function assignedAtFromHistory(
  history: readonly HistoryEntryLike[] | null | undefined,
  assignedToId: string | null | undefined,
): string | null {
  if (!history || history.length === 0 || !assignedToId) return null;
  let assignedAt: HistoryEntryLike | null = null;
  let unassignedAfter = false;
  const ordered = [...history].sort((a, b) => entryTimestamp(a) - entryTimestamp(b));
  for (const entry of ordered) {
    if (entry.action === 'complaint.assign') {
      const details = entryDetails(entry);
      if (details && details.assignedToId === assignedToId) {
        assignedAt = entry;
        unassignedAfter = false;
      }
    } else if (entry.action === 'complaint.unassign' && assignedAt) {
      unassignedAfter = true;
    }
  }
  if (!assignedAt || unassignedAfter) return null;
  return assignedAt.createdAt;
}

const QUERY_FIELDS: (keyof ComplaintListParams)[] = [
  'page',
  'limit',
  'status',
  'typeId',
  'assignedToId',
  'priority',
  'unassigned',
  'overdue',
  'createdById',
  'q',
  'from',
  'to',
  'sort',
  'order',
];

/**
 * Solo el agente SE asignado avanza el estado. `role` se mantiene en la firma
 * por compatibilidad con llamadores existentes; ADMIN/SUPPORT no transicionan.
 */
export function allowedStatusTransitions(
  status: ComplaintStatus,
  role: Role | null | undefined,
  isAssignedSe: boolean,
): ComplaintStatus[] {
  if (role !== 'SE' || !isAssignedSe) return [];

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

/** Solo el agente SE asignado puede responder. ADMIN/SUPPORT reciben 403. */
export function canRespond(
  status: ComplaintStatus,
  role: Role | null | undefined,
  isAssignedSe: boolean,
): boolean {
  if (status === 'ANULADA') return false;
  return role === 'SE' && isAssignedSe;
}

/** Anular es acción de ADMIN/SUPPORT y solo aplica a quejas abiertas. */
export function canCancelComplaint(
  status: ComplaintStatus,
  role: Role | null | undefined,
): boolean {
  if (role !== 'ADMIN' && role !== 'SUPPORT') return false;
  return status === 'PENDIENTE' || status === 'EN_PROCESO';
}

export function canUnassign(status: ComplaintStatus): boolean {
  return status === 'PENDIENTE' || status === 'EN_PROCESO';
}

export function buildComplaintsQuery(params: ComplaintListParams): string {
  const search = new URLSearchParams();

  for (const field of QUERY_FIELDS) {
    const raw = params[field];
    if (raw === undefined || raw === null) continue;
    if (typeof raw === 'boolean') {
      if (raw) search.set(field, 'true');
      continue;
    }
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

function dateStamp(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

/** Nombre local del CSV exportado: `quejas-YYYYMMDD.csv`. */
export function exportFilename(date: Date = new Date()): string {
  return `quejas-${dateStamp(date)}.csv`;
}

/** Nombre local del CSV de analítica: `analitica-YYYYMMDD.csv`. */
export function exportAnalyticsFilename(date: Date = new Date()): string {
  return `analitica-${dateStamp(date)}.csv`;
}

/** Nombre local del CSV de usuarios: `usuarios-YYYYMMDD.csv`. */
export function exportUsersFilename(date: Date = new Date()): string {
  return `usuarios-${dateStamp(date)}.csv`;
}

export const EXPORT_FILTER_FIELDS: (keyof ComplaintListParams)[] = [
  'status',
  'typeId',
  'assignedToId',
  'priority',
  'unassigned',
  'overdue',
  'createdById',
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
    if (typeof raw === 'boolean') {
      if (raw) result[field] = 'true';
      continue;
    }
    const value = field === 'q' ? String(raw).trim() : String(raw);
    if (value === '') continue;
    result[field] = value;
  }
  return result;
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Vencida = dueAt anterior a ahora y estado PENDIENTE o EN_PROCESO. */
export function isOverdue(
  dueAt: string | Date | null | undefined,
  status: ComplaintStatus,
  now: Date = new Date(),
): boolean {
  if (status === 'REALIZADO' || status === 'ANULADA') return false;
  const due = toDate(dueAt);
  if (!due) return false;
  return due.getTime() < now.getTime();
}

/** Duración legible y corta para SLA: minutos, horas o días. */
export function formatSlaDuration(ms: number): string {
  const safe = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const totalMinutes = Math.floor(safe / 60_000);
  if (totalMinutes < 1) return 'menos de 1 min';
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) return `${totalHours} h`;
  const days = Math.floor(totalHours / 24);
  return days === 1 ? '1 día' : `${days} días`;
}

/** Texto de SLA a partir de `dueAt`: Vencida hace X / Vence en X / Sin fecha. */
export function formatSla(
  dueAt: string | Date | null | undefined,
  now: Date = new Date(),
): string {
  const due = toDate(dueAt);
  if (!due) return 'Sin fecha';
  const diff = due.getTime() - now.getTime();
  if (diff >= 0) return `Vence en ${formatSlaDuration(diff)}`;
  return `Vencida hace ${formatSlaDuration(-diff)}`;
}

export function bulkResultText(result: {
  updated: number;
  skipped: number;
}): string {
  return `${result.updated} actualizadas · ${result.skipped} omitidas`;
}

/** Agente SE activo con menor carga abierta (PENDIENTE + EN_PROCESO). */
export function pickLeastLoadedAgent(
  agents: Array<SeWorkloadAgent & { isActive?: boolean }>,
): SeWorkloadAgent | null {
  const active = agents.filter((agent) => agent.isActive !== false);
  if (active.length === 0) return null;
  const sorted = [...active].sort((a, b) => {
    const loadDiff = openWorkload(a.counts ?? {}) - openWorkload(b.counts ?? {});
    if (loadDiff !== 0) return loadDiff;
    const nameDiff = `${a.name} ${a.lastname}`.localeCompare(
      `${b.name} ${b.lastname}`,
    );
    if (nameDiff !== 0) return nameDiff;
    return a.id.localeCompare(b.id);
  });
  return sorted[0] ?? null;
}
