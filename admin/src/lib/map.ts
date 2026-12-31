import type { ComplaintListItem, ComplaintStatus, Priority } from '../types';
import { isOverdue } from './complaints.ts';

/** Centro por defecto (Caracas, Venezuela) y zoom inicial del mapa. */
export const MAP_DEFAULT_CENTER: [number, number] = [10.48, -66.9];
export const MAP_DEFAULT_ZOOM = 6;

export const MAP_PAGE_LIMIT = 100;
export const MAP_MAX_PAGES = 5;
export const MAP_MAX_ROWS = MAP_PAGE_LIMIT * MAP_MAX_PAGES;

/** URL de tiles de OpenStreetMap con atribución requerida. */
export const MAP_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export interface MappedComplaint {
  id: string;
  lat: number;
  lon: number;
  description: string;
  typeName: string;
  status: ComplaintStatus;
  priority: Priority;
  overdue: boolean;
  createdAt: string;
}

export interface MappedSplit {
  mapped: MappedComplaint[];
  missing: number;
}

export function hasValidCoordinates(
  item: Pick<ComplaintListItem, 'locationLat' | 'locationLon'>,
): boolean {
  const { locationLat: lat, locationLon: lon } = item;
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function splitMappedComplaints(
  items: ComplaintListItem[],
  now: Date = new Date(),
): MappedSplit {
  const mapped: MappedComplaint[] = [];
  let missing = 0;
  for (const item of items) {
    if (!hasValidCoordinates(item)) {
      missing += 1;
      continue;
    }
    mapped.push({
      id: item.id,
      lat: item.locationLat as number,
      lon: item.locationLon as number,
      description: item.description,
      typeName: item.type?.name ?? 'Sin tipo',
      status: item.status,
      priority: item.priority,
      overdue: isOverdue(item.dueAt, item.status, now),
      createdAt: item.createdAt,
    });
  }
  return { mapped, missing };
}

/** Une páginas deduplicando por id y respetando el tope de filas del mapa. */
export function mergeMappedPages(
  pages: ComplaintListItem[][],
  maxRows: number = MAP_MAX_ROWS,
): ComplaintListItem[] {
  const seen = new Set<string>();
  const result: ComplaintListItem[] = [];
  for (const page of pages) {
    for (const item of page) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(item);
      if (result.length >= maxRows) return result;
    }
  }
  return result;
}

/** Páginas que se deben pedir (limit 100) según la meta del backend. */
export function mapFetchPageCount(totalPages: number): number {
  if (!Number.isFinite(totalPages) || totalPages < 1) return 1;
  return Math.min(Math.ceil(totalPages), MAP_MAX_PAGES);
}

export const MAP_STATUS_COLORS: Record<ComplaintStatus, string> = {
  PENDIENTE: 'var(--warning)',
  EN_PROCESO: 'var(--info)',
  REALIZADO: 'var(--success)',
  ANULADA: 'var(--muted-foreground)',
};

export const MAP_OVERDUE_COLOR = 'var(--destructive)';

export interface MarkerPathOptions {
  color: string;
  weight: number;
  fillColor: string;
  fillOpacity: number;
}

export function markerPathOptions(
  status: ComplaintStatus,
  overdue: boolean,
): MarkerPathOptions {
  return {
    color: overdue ? MAP_OVERDUE_COLOR : 'var(--card)',
    weight: overdue ? 4 : 2,
    fillColor: MAP_STATUS_COLORS[status] ?? 'var(--muted-foreground)',
    fillOpacity: 0.9,
  };
}
