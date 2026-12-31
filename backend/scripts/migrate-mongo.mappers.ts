import type { ComplaintStatus, Role } from '../generated/client';

export interface Counter {
  created: number;
  skipped: number;
}

export interface MigrationReport {
  dryRun: boolean;
  users: Counter;
  complaintTypes: Counter;
  complaints: Counter;
  responses: Counter;
  notifications: Counter;
}

export interface OldComplaintDoc {
  _id?: unknown;
  description?: unknown;
  type_id?: unknown;
  status_id?: unknown;
  assignedTo?: unknown;
  createdBy?: unknown;
  location_coordinates?: { lat?: unknown; lon?: unknown } | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ComplaintRefs {
  userIdByOldId: Map<string, string>;
  typeIdByOldId: Map<string, string>;
  statusNameByOldId: Map<string, string>;
}

export function pickRole(roleNames: string[]): Role {
  const normalized = roleNames.map((name) => name.trim().toLowerCase());
  if (normalized.includes('admin')) return 'ADMIN';
  if (normalized.includes('support')) return 'SUPPORT';
  if (normalized.includes('se')) return 'SE';
  return 'CIUDADANO';
}

export function mapStatusName(name: string | undefined): ComplaintStatus {
  if (typeof name !== 'string') return 'PENDIENTE';
  switch (name.trim().toLowerCase()) {
    case 'pendiente':
      return 'PENDIENTE';
    case 'en proceso':
      return 'EN_PROCESO';
    case 'realizado':
      return 'REALIZADO';
    default:
      return 'PENDIENTE';
  }
}

function callToHexString(
  value: unknown,
  candidate: { toHexString?: unknown },
): string | undefined {
  if (typeof candidate.toHexString !== 'function') return undefined;
  const result: unknown = (
    candidate.toHexString as (this: unknown) => unknown
  ).call(value);
  return typeof result === 'string' ? result : undefined;
}

export function toText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (value === null || value === undefined) return '';
  const candidate = value as { toHexString?: unknown };
  return callToHexString(value, candidate) ?? '';
}

export function toIdString(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  const candidate = value as { toHexString?: unknown };
  return callToHexString(value, candidate);
}

export function normalizeCi(value: unknown): string {
  return toText(value).trim().replace(/\./g, '');
}

export function normalizeEmail(value: unknown): string {
  return toText(value).trim().toLowerCase();
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export function mapCoordinates(input?: { lat?: unknown; lon?: unknown }): {
  locationLat: number | null;
  locationLon: number | null;
} {
  return {
    locationLat: toNumberOrNull(input?.lat),
    locationLon: toNumberOrNull(input?.lon),
  };
}

function toDate(value: unknown): Date | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return undefined;
}

export function mapComplaintCreateInput(
  doc: OldComplaintDoc,
  refs: ComplaintRefs,
): {
  description: string;
  typeId: string;
  status: ComplaintStatus;
  createdById: string;
  assignedToId: string | null;
  locationLat: number | null;
  locationLon: number | null;
  createdAt: Date;
  updatedAt: Date;
} | null {
  const createdOldId = toIdString(doc.createdBy);
  const typeOldId = toIdString(doc.type_id);
  const createdById = createdOldId
    ? refs.userIdByOldId.get(createdOldId)
    : undefined;
  const typeId = typeOldId ? refs.typeIdByOldId.get(typeOldId) : undefined;

  if (!createdById || !typeId) return null;

  const statusOldId = toIdString(doc.status_id);
  const statusName = statusOldId
    ? refs.statusNameByOldId.get(statusOldId)
    : undefined;
  const assignedOldId = toIdString(doc.assignedTo);
  const assignedToId = assignedOldId
    ? (refs.userIdByOldId.get(assignedOldId) ?? null)
    : null;
  const { locationLat, locationLon } = mapCoordinates(
    doc.location_coordinates ?? undefined,
  );
  const createdAt = toDate(doc.createdAt) ?? new Date();
  const updatedAt = toDate(doc.updatedAt) ?? createdAt;

  return {
    description: toText(doc.description),
    typeId,
    status: mapStatusName(statusName),
    createdById,
    assignedToId,
    locationLat,
    locationLon,
    createdAt,
    updatedAt,
  };
}
