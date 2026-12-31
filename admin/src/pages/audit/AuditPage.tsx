import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, History } from 'lucide-react';
import { listAudit } from '@/api/audit';
import { listUsers } from '@/api/users';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import {
  FilterBar,
  FilterCount,
  SearchField,
} from '@/components/shared/FilterBar';
import { Pagination } from '@/components/shared/Pagination';
import {
  CardListSkeleton,
  TableSkeleton,
} from '@/components/shared/TableSkeleton';
import { UpdatedAgo } from '@/components/shared/UpdatedAgo';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePagination } from '@/hooks/usePagination';
import {
  AUDIT_ENTITY_OPTIONS,
  auditDescription,
  auditDetailsJson,
  auditDetailsSummary,
  auditEntityLabel,
  shortId,
} from '@/lib/audit';
import { dateRangeParams } from '@/lib/complaints';
import { formatDateTime } from '@/lib/date';
import { fullName } from '@/lib/format';
import { historyActionLabel } from '@/lib/labels';
import type { AuditListParams } from '@/types';

function EntityReference({
  entityType,
  entityId,
}: {
  entityType: string;
  entityId: string | null;
}) {
  if (entityType === 'Complaint' && entityId) {
    return (
      <Link
        to={`/complaints/${entityId}`}
        title={entityId}
        className="inline-flex min-h-6 items-center rounded font-mono text-xs font-medium text-primary underline underline-offset-2 hover:text-primary/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {shortId(entityId)}
      </Link>
    );
  }
  return (
    <code
      className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
      title={entityId ?? undefined}
    >
      {shortId(entityId)}
    </code>
  );
}

function AuditDetailsDisclosure({
  details,
}: {
  details: Record<string, unknown> | null | undefined;
}) {
  if (auditDetailsSummary(details) === '—') return null;
  return (
    <details className="group mt-1">
      <summary className="inline-flex min-h-6 cursor-pointer list-none items-center gap-1 rounded text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronRight
          size={12}
          aria-hidden="true"
          className="transition-transform group-open:rotate-90 motion-reduce:transition-none"
        />
        Ver datos
      </summary>
      <pre className="mt-1 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-border bg-surface-container-low px-2 py-1.5 text-xs text-muted-foreground">
        {auditDetailsJson(details)}
      </pre>
    </details>
  );
}

export function AuditPage() {
  const { page, limit, handlePageChange, setPage } = usePagination();
  const [action, setAction] = useState('');
  const debouncedAction = useDebouncedValue(action, 300);
  const [entityType, setEntityType] = useState('');
  const [actorId, setActorId] = useState('');
  const [actorLabel, setActorLabel] = useState('');
  const [actorSearch, setActorSearch] = useState('');
  const debouncedActorSearch = useDebouncedValue(actorSearch, 250);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const resetPage = () => setPage(1);

  const actorUsersQuery = useQuery({
    queryKey: ['users', 'audit-search', debouncedActorSearch.trim()],
    queryFn: () =>
      listUsers({
        page: 1,
        limit: 20,
        q: debouncedActorSearch.trim() || undefined,
      }),
  });

  const range = dateRangeParams(fromDate, toDate);
  const params: AuditListParams = {
    page,
    limit,
    action: debouncedAction.trim() || undefined,
    actorId: actorId || undefined,
    entityType: entityType || undefined,
    from: range.from,
    to: range.to,
  };

  const auditQuery = useQuery({
    queryKey: ['audit', 'list', params],
    queryFn: () => listAudit(params),
    placeholderData: keepPreviousData,
  });

  const meta = auditQuery.data?.meta;
  const entries = auditQuery.data?.data ?? [];
  const actorUsers = actorUsersQuery.data?.data ?? [];
  const actorInResults = actorUsers.some((item) => item.id === actorId);

  useEffect(() => {
    if (!meta) return;
    const lastPage = Math.max(meta.totalPages, 1);
    if (page > lastPage) setPage(lastPage);
  }, [meta, page, setPage]);

  return (
    <div>
      <PageHeader
        title="Auditoría"
        description="Historial global de acciones administrativas y de atención."
      />

      <FilterBar
        search={
          <SearchField
            id="audit-action"
            value={action}
            onChange={(value) => {
              setAction(value);
              resetPage();
            }}
            placeholder="Acción: complaint.* o complaint.assign"
            label="Buscar acción"
          />
        }
        filters={
          <>
            <Select
              aria-label="Tipo de entidad"
              value={entityType}
              onChange={(event) => {
                setEntityType(event.target.value);
                resetPage();
              }}
              className="sm:w-48"
            >
              <option value="">Todas las entidades</option>
              {AUDIT_ENTITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>

            <Input
              type="search"
              value={actorSearch}
              onChange={(event) => setActorSearch(event.target.value)}
              aria-label="Buscar actor"
              placeholder="Buscar actor…"
              className="sm:w-40"
            />

            <Select
              aria-label="Actor"
              value={actorId}
              onChange={(event) => {
                const next = event.target.value;
                setActorId(next);
                const found = actorUsers.find((item) => item.id === next);
                setActorLabel(found ? fullName(found) : '');
                resetPage();
              }}
              className="sm:w-48"
            >
              <option value="">Todos los actores</option>
              {actorId && !actorInResults && (
                <option value={actorId}>
                  {actorLabel || 'Actor seleccionado'}
                </option>
              )}
              {actorUsers.map((item) => (
                <option key={item.id} value={item.id}>
                  {fullName(item)} ({item.email})
                </option>
              ))}
            </Select>
          </>
        }
        secondary={
          <>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="audit-from"
                  className="shrink-0 text-xs font-medium text-muted-foreground"
                >
                  Desde
                </label>
                <Input
                  id="audit-from"
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => {
                    setFromDate(event.target.value);
                    resetPage();
                  }}
                  className="sm:w-36"
                />
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="audit-to"
                  className="shrink-0 text-xs font-medium text-muted-foreground"
                >
                  Hasta
                </label>
                <Input
                  id="audit-to"
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(event) => {
                    setToDate(event.target.value);
                    resetPage();
                  }}
                  className="sm:w-36"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:ml-auto">
              {meta && <FilterCount>{meta.total} registros</FilterCount>}
              <UpdatedAgo timestamp={auditQuery.dataUpdatedAt} />
            </div>
          </>
        }
      />

      {auditQuery.isLoading ? (
        <>
          <TableSkeleton className="hidden md:block" rows={7} columns={5} />
          <CardListSkeleton items={4} className="md:hidden" />
        </>
      ) : auditQuery.isError ? (
        <ErrorState
          title="No se pudo cargar la auditoría"
          message="Revisa tu conexión e inténtalo de nuevo."
          onRetry={() => void auditQuery.refetch()}
        />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={History}
          title="No hay registros de auditoría"
          description="Ajusta los filtros o intenta con otro rango de fechas."
        />
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <TableHeader sticky>
                <TableRow>
                  <TableHead>Fecha y hora</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Acción</TableHead>
                  <TableHead>Entidad</TableHead>
                  <TableHead>Detalle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => {
                  const description = auditDescription(
                    entry.action,
                    entry.details,
                  );
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {formatDateTime(entry.createdAt)}
                        </span>
                      </TableCell>
                      <TableCell>
                        {entry.actor ? fullName(entry.actor) : 'Sistema'}
                      </TableCell>
                      <TableCell
                        className="font-medium"
                        title={entry.action}
                      >
                        {historyActionLabel(entry.action)}
                      </TableCell>
                      <TableCell>
                        <span
                          className="font-medium"
                          title={entry.entityType}
                        >
                          {auditEntityLabel(entry.entityType)}
                        </span>{' '}
                        <EntityReference
                          entityType={entry.entityType}
                          entityId={entry.entityId}
                        />
                      </TableCell>
                      <TableCell className="max-w-[22rem] whitespace-normal">
                        <p
                          className="whitespace-normal break-words text-sm text-foreground"
                          title={entry.action}
                        >
                          {description || '—'}
                        </p>
                        <AuditDetailsDisclosure details={entry.details} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="space-y-3 md:hidden">
            {entries.map((entry) => {
              const description = auditDescription(
                entry.action,
                entry.details,
              );
              return (
                <Card key={entry.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {historyActionLabel(entry.action)}
                    </p>
                    <span className="font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Actor: {entry.actor ? fullName(entry.actor) : 'Sistema'}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    Entidad: {auditEntityLabel(entry.entityType)}
                    <EntityReference
                      entityType={entry.entityType}
                      entityId={entry.entityId}
                    />
                  </p>
                  <p className="mt-2 whitespace-normal break-words text-sm text-foreground">
                    {description || '—'}
                  </p>
                  <AuditDetailsDisclosure details={entry.details} />
                </Card>
              );
            })}
          </div>

          {meta && meta.total > 0 && (
            <Pagination
              page={page}
              totalPages={meta.totalPages}
              total={meta.total}
              onPageChange={handlePageChange}
              summary={`Mostrando ${(page - 1) * limit + 1}–${Math.min(page * limit, meta.total)} de ${meta.total} registros`}
            />
          )}
        </>
      )}
    </div>
  );
}
