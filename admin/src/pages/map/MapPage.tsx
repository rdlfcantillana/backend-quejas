import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { listComplaints } from '@/api/complaints';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { FilterBar, SearchField } from '@/components/shared/FilterBar';
import { LoadingState } from '@/components/shared/LoadingState';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { getErrorMessage } from '@/lib/apiError';
import {
  MAP_ATTRIBUTION,
  MAP_DEFAULT_CENTER,
  MAP_DEFAULT_ZOOM,
  MAP_MAX_ROWS,
  MAP_PAGE_LIMIT,
  MAP_TILE_URL,
  mapFetchPageCount,
  markerPathOptions,
  mergeMappedPages,
  splitMappedComplaints,
  type MappedComplaint,
} from '@/lib/map';
import {
  PRIORITY_LABELS,
  PRIORITY_ORDER,
  STATUS_LABELS,
  STATUS_ORDER,
  priorityBadgeTone,
  priorityLabel,
  statusBadgeTone,
  statusLabel,
} from '@/lib/labels';
import { truncate } from '@/lib/format';
import type {
  ComplaintListItem,
  ComplaintStatus,
  Priority,
} from '@/types';

export interface MapFilters {
  status?: ComplaintStatus;
  priority?: Priority;
  q?: string;
}

async function fetchMappedComplaints(filters: MapFilters): Promise<ComplaintListItem[]> {
  const first = await listComplaints({
    ...filters,
    page: 1,
    limit: MAP_PAGE_LIMIT,
    sort: 'createdAt',
    order: 'desc',
  });
  const totalPages = mapFetchPageCount(first.meta.totalPages);
  const pages: ComplaintListItem[][] = [first.data];
  for (let page = 2; page <= totalPages; page += 1) {
    const next = await listComplaints({
      ...filters,
      page,
      limit: MAP_PAGE_LIMIT,
      sort: 'createdAt',
      order: 'desc',
    });
    if (next.data.length === 0) break;
    pages.push(next.data);
  }
  return mergeMappedPages(pages, MAP_MAX_ROWS);
}

const LEGEND_ITEMS: { label: string; swatch: string }[] = [
  { label: STATUS_LABELS.PENDIENTE, swatch: 'bg-warning' },
  { label: STATUS_LABELS.EN_PROCESO, swatch: 'bg-info' },
  { label: STATUS_LABELS.REALIZADO, swatch: 'bg-success' },
  { label: STATUS_LABELS.ANULADA, swatch: 'bg-muted-foreground' },
];

export function MapPage() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [status, setStatus] = useState<ComplaintStatus | ''>('');
  const [priority, setPriority] = useState<Priority | ''>('');

  const filters: MapFilters = {
    status: status || undefined,
    priority: priority || undefined,
    q: debouncedSearch.trim() || undefined,
  };

  const mapQuery = useQuery({
    queryKey: ['complaints', 'map', filters],
    queryFn: () => fetchMappedComplaints(filters),
  });

  const rows = mapQuery.data ?? [];
  const { mapped, missing } = splitMappedComplaints(rows);

  return (
    <div>
      <PageHeader
        title="Mapa de quejas"
        description="Ubicación de las quejas ciudadanas registradas con coordenadas."
      />

      <FilterBar
        search={
          <SearchField
            id="map-search"
            value={search}
            onChange={setSearch}
            placeholder="Buscar por descripción"
            label="Buscar quejas en el mapa"
          />
        }
        filters={
          <>
            <Select
              aria-label="Estado"
              value={status}
              onChange={(event) => setStatus(event.target.value as ComplaintStatus | '')}
              className="sm:w-48"
            >
              <option value="">Todos los estados</option>
              {STATUS_ORDER.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Prioridad"
              value={priority}
              onChange={(event) => setPriority(event.target.value as Priority | '')}
              className="sm:w-52"
            >
              <option value="">Todas las prioridades</option>
              {PRIORITY_ORDER.map((value) => (
                <option key={value} value={value}>
                  {PRIORITY_LABELS[value]}
                </option>
              ))}
            </Select>
          </>
        }
        trailing={
          mapQuery.data ? (
            <p
              className="text-xs tabular-nums text-muted-foreground"
              aria-live="polite"
            >
              {mapped.length} con ubicación · {missing} sin coordenadas
            </p>
          ) : undefined
        }
      />

      {mapQuery.isLoading ? (
        <LoadingState />
      ) : mapQuery.isError ? (
        <ErrorState
          title="No se pudo cargar el mapa"
          message={getErrorMessage(mapQuery.error)}
          onRetry={() => void mapQuery.refetch()}
        />
      ) : mapped.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No hay quejas con ubicación"
          description="No hay quejas con ubicación en este filtro. Ajusta los filtros o registra quejas con coordenadas desde la aplicación ciudadana."
        />
      ) : (
        <Card className="overflow-hidden p-0">
          <div
            role="region"
            aria-label="Mapa de quejas con ubicación"
            className="h-[70vh] min-h-[420px] w-full overflow-hidden"
          >
            <MapContainer
              center={MAP_DEFAULT_CENTER}
              zoom={MAP_DEFAULT_ZOOM}
              scrollWheelZoom
              className="h-full w-full"
            >
              <PreventFocusScroll />
              <TileLayer url={MAP_TILE_URL} attribution={MAP_ATTRIBUTION} />
              {mapped.map((item) => (
                <ComplaintMarker key={item.id} item={item} />
              ))}
            </MapContainer>
          </div>
        </Card>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ul
          className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground"
          aria-label="Leyenda del mapa"
        >
          {LEGEND_ITEMS.map((entry) => (
            <li key={entry.label} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`size-3 shrink-0 rounded-full ${entry.swatch}`}
              />
              {entry.label}
            </li>
          ))}
          <li className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-3 shrink-0 rounded-full border-2 border-destructive bg-card"
            />
            Vencida (borde rojo)
          </li>
        </ul>
        {mapQuery.dataUpdatedAt > 0 && (
          <p className="text-xs text-muted-foreground">
            Hasta {MAP_MAX_ROWS} quejas recientes.
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Leaflet enfoca el contenedor del mapa en mousedown. Sin `preventScroll` el navegador
 * desplaza el `main` scrolleable para traerlo a la vista y el marcador se mueve antes
 * del mouseup, así que el primer clic solo enfoca y no abre el popup.
 */
function PreventFocusScroll() {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    const ownFocus = Object.prototype.hasOwnProperty.call(container, 'focus');
    const originalFocus = container.focus;

    container.focus = function focusWithoutScroll(this: HTMLElement, options?: FocusOptions) {
      originalFocus.call(this, { preventScroll: true, ...options });
    };

    return () => {
      if (ownFocus) {
        container.focus = originalFocus;
      } else {
        delete (container as { focus?: typeof originalFocus }).focus;
      }
    };
  }, [map]);

  return null;
}

function ComplaintMarker({ item }: { item: MappedComplaint }) {
  return (
    <CircleMarker
      center={[item.lat, item.lon]}
      radius={item.overdue ? 10 : 8}
      pathOptions={markerPathOptions(item.status, item.overdue)}
    >
      <Popup>
        <div className="min-w-48 max-w-64 space-y-1.5 text-sm text-foreground">
          <p className="font-semibold leading-snug">
            {truncate(item.description, 90)}
          </p>
          <p className="text-xs text-muted-foreground">{item.typeName}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={statusBadgeTone(item.status)}>
              {statusLabel(item.status)}
            </Badge>
            <Badge tone={priorityBadgeTone(item.priority)}>
              Prioridad {priorityLabel(item.priority)}
            </Badge>
            {item.overdue && <Badge tone="danger">Vencida</Badge>}
          </div>
          <Link
            to={`/complaints/${item.id}`}
            className="inline-flex min-h-9 items-center font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Ver queja
          </Link>
        </div>
      </Popup>
    </CircleMarker>
  );
}
