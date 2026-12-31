import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Eye,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  bulkDeleteComplaints,
  bulkUnassignComplaints,
  deleteComplaint,
  exportComplaintsCsv,
  getComplaintStats,
  getComplaintTypes,
  listAssignedComplaints,
  listComplaints,
  unassignComplaint,
} from '@/api/complaints';
import { getSeWorkload, getUser } from '@/api/users';
import { AssignModal } from '@/components/complaints/AssignModal';
import { BulkAssignModal } from '@/components/complaints/BulkAssignModal';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { FilterBar, SearchField } from '@/components/shared/FilterBar';
import { Pagination } from '@/components/shared/Pagination';
import {
  CardListSkeleton,
  TableSkeleton,
} from '@/components/shared/TableSkeleton';
import {
  RowActionsMenu,
  type RowAction,
} from '@/components/shared/RowActionsMenu';
import { UpdatedAgo } from '@/components/shared/UpdatedAgo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FilterChip } from '@/components/ui/FilterChip';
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
import { getErrorMessage } from '@/lib/apiError';
import {
  bulkResultText,
  canUnassign,
  dateRangeParams,
  exportFilename,
  isOverdue,
} from '@/lib/complaints';
import { formatDate } from '@/lib/date';
import { fullName, truncate } from '@/lib/format';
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
import { canManageComplaints, isAdminRole } from '@/lib/roles';
import type {
  BulkResult,
  ComplaintListItem,
  ComplaintListParams,
  ComplaintSortField,
  ComplaintStatus,
  Priority,
} from '@/types';
import { useAuthStore } from '@/stores/auth.store';

interface ComplaintsPageProps {
  mode: 'all' | 'assigned';
}

const EMPTY_SELECTION = new Set<string>();

const CHIP_LABELS: Record<ComplaintStatus, string> = {
  PENDIENTE: 'Pendientes',
  EN_PROCESO: 'En proceso',
  REALIZADO: 'Realizadas',
  ANULADA: 'Anuladas',
};

function SortableHead({
  field,
  label,
  sort,
  order,
  onSort,
  className,
}: {
  field: ComplaintSortField;
  label: string;
  sort: ComplaintSortField;
  order: 'asc' | 'desc';
  onSort: (field: ComplaintSortField) => void;
  className?: string;
}) {
  const active = sort === field;
  const ariaSort = active
    ? order === 'asc'
      ? 'ascending'
      : 'descending'
    : 'none';
  const Icon = !active ? ArrowUpDown : order === 'asc' ? ArrowUp : ArrowDown;
  return (
    <TableHead aria-sort={ariaSort} className={className}>
      <button
        type="button"
        onClick={() => onSort(field)}
        title={`Ordenar por ${label}`}
        className="inline-flex min-h-7 items-center gap-1 rounded-sm text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
      >
        {label}
        <Icon
          size={13}
          aria-hidden="true"
          className={active ? 'text-primary' : 'opacity-55'}
        />
      </button>
    </TableHead>
  );
}

export function ComplaintsPage({ mode }: ComplaintsPageProps) {
  const isAll = mode === 'all';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const [searchParams, setSearchParams] = useSearchParams();

  const { page, limit, handlePageChange, setPage } = usePagination();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [status, setStatus] = useState<ComplaintStatus | ''>('');
  const [priority, setPriority] = useState<Priority | ''>('');
  const [unassigned, setUnassigned] = useState(false);
  const [overdue, setOverdue] = useState(false);
  const [typeId, setTypeId] = useState('');
  const [assignedToId, setAssignedToId] = useState(
    () => searchParams.get('assignedToId') ?? '',
  );
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState<ComplaintSortField>('createdAt');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [exporting, setExporting] = useState(false);

  const [assignTarget, setAssignTarget] = useState<ComplaintListItem | null>(null);
  const [unassignTarget, setUnassignTarget] = useState<ComplaintListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ComplaintListItem | null>(null);
  const [selection, setSelection] = useState<{
    key: string;
    ids: Set<string>;
  }>({ key: '', ids: new Set() });
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const headerCheckboxRef = useRef<HTMLInputElement>(null);

  const canBulk = isAll && canManageComplaints(user?.role);
  const createdById = isAll ? searchParams.get('createdById') ?? '' : '';
  const selectionKey = JSON.stringify([
    mode,
    page,
    debouncedSearch,
    status,
    typeId,
    assignedToId,
    priority,
    unassigned,
    overdue,
    fromDate,
    toDate,
    sort,
    order,
    createdById,
  ]);
  const selectedIds =
    selection.key === selectionKey ? selection.ids : EMPTY_SELECTION;

  const params: ComplaintListParams = {
    page,
    limit,
    status: status || undefined,
    q: debouncedSearch.trim() || undefined,
    priority: priority || undefined,
    overdue: overdue || undefined,
    sort,
    order,
  };
  if (isAll) {
    params.typeId = typeId || undefined;
    params.assignedToId = assignedToId || undefined;
    params.unassigned = unassigned || undefined;
    params.createdById = createdById || undefined;
    const range = dateRangeParams(fromDate, toDate);
    params.from = range.from;
    params.to = range.to;
  }

  const listQuery = useQuery({
    queryKey: ['complaints', 'list', mode, params],
    queryFn: () => (isAll ? listComplaints(params) : listAssignedComplaints(params)),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });

  const statsQuery = useQuery({
    queryKey: ['complaints', 'stats'],
    queryFn: getComplaintStats,
    enabled: isAll,
  });

  const typesQuery = useQuery({
    queryKey: ['complaint-types', 'list', false],
    queryFn: () => getComplaintTypes(false),
    enabled: isAll,
  });

  const workloadQuery = useQuery({
    queryKey: ['users', 'se-workload'],
    queryFn: getSeWorkload,
    enabled: isAll,
  });

  const clearSelection = () => {
    setSelection({ key: selectionKey, ids: new Set() });
  };

  const updateSelection = (updater: (current: Set<string>) => Set<string>) => {
    setSelection((current) => {
      const base =
        current.key === selectionKey ? current.ids : new Set<string>();
      return { key: selectionKey, ids: updater(base) };
    });
  };

  const invalidateAfterBulk = () => {
    void queryClient.invalidateQueries({ queryKey: ['complaints'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
    void queryClient.invalidateQueries({ queryKey: ['users'] });
  };

  const unassignMutation = useMutation({
    mutationFn: (id: string) => unassignComplaint(id),
    onSuccess: () => {
      toast.success('Queja desasignada');
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      setUnassignTarget(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteComplaint(id),
    onSuccess: () => {
      toast.success('Queja eliminada');
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      setDeleteTarget(null);
    },
  });

  const bulkUnassignMutation = useMutation({
    mutationFn: (ids: string[]) =>
      bulkUnassignComplaints(ids, { silentError: true }),
    onSuccess: (result) => {
      toast.success(bulkResultText(result));
      clearSelection();
      invalidateAfterBulk();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) =>
      bulkDeleteComplaints(ids, { silentError: true }),
    onSuccess: (result) => {
      toast.success(bulkResultText(result));
      clearSelection();
      setBulkDeleteOpen(false);
      invalidateAfterBulk();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const meta = listQuery.data?.meta;
  const complaints = listQuery.data?.data ?? [];

  const createdByFromList = createdById
    ? complaints.find((item) => item.createdBy.id === createdById)?.createdBy
    : undefined;

  const createdByUserQuery = useQuery({
    queryKey: ['users', 'detail', createdById],
    queryFn: () => getUser(createdById as string),
    enabled:
      isAll &&
      Boolean(createdById) &&
      !createdByFromList &&
      isAdminRole(user?.role),
    retry: false,
  });

  const createdByName = createdByFromList
    ? fullName(createdByFromList)
    : createdByUserQuery.data
      ? fullName(createdByUserQuery.data)
      : 'Ciudadano';

  useEffect(() => {
    if (!meta) return;
    const lastPage = Math.max(meta.totalPages, 1);
    if (page > lastPage) setPage(lastPage);
  }, [meta, page, setPage]);

  const pageIds = complaints.map((item) => item.id);
  const allPageSelected =
    complaints.length > 0 && complaints.every((item) => selectedIds.has(item.id));
  const somePageSelected =
    complaints.some((item) => selectedIds.has(item.id)) && !allPageSelected;

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = somePageSelected;
    }
  }, [somePageSelected, allPageSelected, selectedIds]);

  const toggleSelectOne = (id: string) => {
    updateSelection((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    updateSelection((current) => {
      const next = new Set(current);
      if (allPageSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  };

  const resetPage = () => setPage(1);

  const toggleSort = (field: ComplaintSortField) => {
    if (sort === field) {
      setOrder((current) => (current === 'asc' ? 'desc' : 'asc'));
    } else {
      setSort(field);
      setOrder('desc');
    }
    resetPage();
  };

  const clearCreatedBy = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('createdById');
    setSearchParams(next, { replace: true });
    resetPage();
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await exportComplaintsCsv(params);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = exportFilename();
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('CSV exportado');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const handleBulkAssigned = (_result: BulkResult) => {
    clearSelection();
    setBulkAssignOpen(false);
  };

  const actionsFor = (complaint: ComplaintListItem): RowAction[] => {
    const actions: RowAction[] = [
      {
        id: 'view',
        label: 'Ver',
        icon: Eye,
        onSelect: () => navigate(`/complaints/${complaint.id}`),
      },
    ];

    if (!isAll) return actions;

    actions.push({
      id: 'assign',
      label: 'Asignar',
      icon: UserPlus,
      onSelect: () => setAssignTarget(complaint),
      disabled:
        complaint.status === 'REALIZADO' || complaint.status === 'ANULADA',
    });

    if (complaint.assignedTo && canUnassign(complaint.status)) {
      actions.push({
        id: 'unassign',
        label: 'Desasignar',
        icon: UserMinus,
        onSelect: () => setUnassignTarget(complaint),
      });
    }

    if (isAdminRole(user?.role)) {
      actions.push({
        id: 'delete',
        label: 'Eliminar',
        icon: Trash2,
        tone: 'danger',
        onSelect: () => setDeleteTarget(complaint),
      });
    }

    return actions;
  };

  const statusFilter = (
    <Select
      aria-label="Estado"
      value={status}
      onChange={(event) => {
        setStatus(event.target.value as ComplaintStatus | '');
        resetPage();
      }}
      className="sm:w-48"
    >
      <option value="">Todos los estados</option>
      {STATUS_ORDER.map((value) => (
        <option key={value} value={value}>
          {STATUS_LABELS[value]}
        </option>
      ))}
    </Select>
  );

  const filterChips = (
    <div
      className="mb-3 flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label="Filtros rápidos"
    >
      {isAll && (
        <>
          <FilterChip
            active={status === ''}
            count={statsQuery.data?.total}
            onClick={() => {
              setStatus('');
              resetPage();
            }}
          >
            Todas
          </FilterChip>
          {STATUS_ORDER.map((value) => (
            <FilterChip
              key={value}
              active={status === value}
              count={statsQuery.data?.porEstado?.[value]}
              onClick={() => {
                setStatus(value);
                resetPage();
              }}
            >
              {CHIP_LABELS[value]}
            </FilterChip>
          ))}
          <FilterChip
            active={unassigned}
            onClick={() => {
              const next = !unassigned;
              setUnassigned(next);
              if (next) setAssignedToId('');
              resetPage();
            }}
          >
            Sin asignar
          </FilterChip>
        </>
      )}
      <FilterChip
        active={overdue}
        onClick={() => {
          setOverdue((current) => !current);
          resetPage();
        }}
      >
        Vencidas
      </FilterChip>
      {isAll && createdById && (
        <FilterChip
          active
          icon={X}
          onClick={clearCreatedBy}
          aria-label={`Quitar filtro de ciudadano ${createdByName}`}
          title="Quitar filtro de ciudadano"
        >
          Ciudadano: {createdByName}
        </FilterChip>
      )}
    </div>
  );

  const bulkBar =
    canBulk && selectedIds.size > 0 ? (
      <Card
        className="mb-3 flex flex-col gap-3 border-primary/35 bg-primary-soft px-3 py-2.5 text-primary-soft-foreground sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
        role="region"
        aria-label="Acciones masivas"
      >
        <p className="text-sm font-semibold tabular-nums" aria-live="polite">
          {selectedIds.size} {selectedIds.size === 1 ? 'seleccionada' : 'seleccionadas'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setBulkAssignOpen(true)}
            leftIcon={<UserPlus size={15} aria-hidden="true" />}
          >
            Asignar…
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => bulkUnassignMutation.mutate(Array.from(selectedIds))}
            isLoading={bulkUnassignMutation.isPending}
            disabled={bulkDeleteMutation.isPending}
            leftIcon={<UserMinus size={15} aria-hidden="true" />}
          >
            Desasignar
          </Button>
          {isAdminRole(user?.role) && (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setBulkDeleteOpen(true)}
              disabled={bulkUnassignMutation.isPending}
              leftIcon={<Trash2 size={15} aria-hidden="true" />}
            >
              Eliminar
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={clearSelection}>
            Limpiar selección
          </Button>
        </div>
      </Card>
    ) : null;

  const listContent = listQuery.isLoading ? (
    <>
      <TableSkeleton className="hidden lg:block" rows={6} columns={6} />
      <CardListSkeleton items={4} />
    </>
  ) : listQuery.isError ? (
    <ErrorState
      title="No se pudieron cargar las quejas"
      message="Revisa tu conexión e inténtalo de nuevo."
      onRetry={() => void listQuery.refetch()}
    />
  ) : complaints.length === 0 ? (
    <EmptyState
      title="No hay quejas"
      description="Ajusta los filtros o intenta con otra búsqueda."
    />
  ) : (
    <>
      <div className="hidden lg:block">
        <Table>
          <TableHeader sticky>
            <TableRow>
              {canBulk && (
                <TableHead className="w-12 pr-0">
                  <input
                    ref={headerCheckboxRef}
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectPage}
                    aria-label="Seleccionar todas las quejas de la página"
                    className="size-6 cursor-pointer accent-primary align-middle"
                  />
                </TableHead>
              )}
              <TableHead>Descripción</TableHead>
              <TableHead className="hidden 2xl:table-cell">Tipo</TableHead>
              <TableHead>Ciudadano</TableHead>
              <TableHead>Estado</TableHead>
              <SortableHead
                field="priority"
                label="Prioridad"
                sort={sort}
                order={order}
                onSort={toggleSort}
              />
              <TableHead className="hidden xl:table-cell">Asignado a</TableHead>
              <SortableHead
                field="createdAt"
                label="Creada"
                sort={sort}
                order={order}
                onSort={toggleSort}
              />
              <SortableHead
                field="updatedAt"
                label="Actualizada"
                sort={sort}
                order={order}
                onSort={toggleSort}
                className="hidden 2xl:table-cell"
              />
              <SortableHead
                field="dueAt"
                label="Vence"
                sort={sort}
                order={order}
                onSort={toggleSort}
                className="hidden 2xl:table-cell"
              />
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {complaints.map((complaint) => {
              const overdueRow = isOverdue(complaint.dueAt, complaint.status);
              const selected = selectedIds.has(complaint.id);
              return (
                <TableRow
                  key={complaint.id}
                  className={selected ? 'bg-primary-soft/40' : undefined}
                >
                  {canBulk && (
                    <TableCell className="pr-0">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelectOne(complaint.id)}
                        aria-label={`Seleccionar queja de ${fullName(complaint.createdBy)}: ${truncate(complaint.description, 40)}`}
                        className="size-6 cursor-pointer accent-primary align-middle"
                      />
                    </TableCell>
                  )}
                  <TableCell
                    className="max-w-[18rem] truncate font-medium 2xl:max-w-[22rem]"
                    title={complaint.description}
                  >
                    <Link
                      to={`/complaints/${complaint.id}`}
                      className="rounded-sm py-1.5 text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
                    >
                      {complaint.description}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden 2xl:table-cell">{complaint.type.name}</TableCell>
                  <TableCell>
                    <Link
                      to={`/complaints?createdById=${complaint.createdBy.id}`}
                      className="inline-flex min-h-7 items-center rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {fullName(complaint.createdBy)}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge tone={statusBadgeTone(complaint.status)}>
                      {statusLabel(complaint.status)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={priorityBadgeTone(complaint.priority)}>
                        {priorityLabel(complaint.priority)}
                      </Badge>
                      {overdueRow && <Badge tone="danger">Vencida</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    {complaint.assignedTo ? (
                      fullName(complaint.assignedTo)
                    ) : (
                      <span className="text-muted-foreground">Sin asignar</span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {formatDate(complaint.createdAt)}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-muted-foreground 2xl:table-cell">
                    {formatDate(complaint.updatedAt)}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-muted-foreground 2xl:table-cell">
                    {complaint.dueAt ? formatDate(complaint.dueAt) : '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end">
                      <RowActionsMenu
                        label={`queja de ${fullName(complaint.createdBy)}`}
                        actions={actionsFor(complaint)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-2.5 lg:hidden">
        {complaints.map((complaint) => {
          const overdueRow = isOverdue(complaint.dueAt, complaint.status);
          const selected = selectedIds.has(complaint.id);
          return (
            <Card
              key={complaint.id}
              className={selected ? 'border-primary p-4' : 'p-4'}
            >
              <div className="flex items-start gap-2">
                {canBulk && (
                  <label className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleSelectOne(complaint.id)}
                      aria-label={`Seleccionar queja de ${fullName(complaint.createdBy)}: ${truncate(complaint.description, 40)}`}
                      className="size-5 cursor-pointer accent-primary"
                    />
                  </label>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    <Link
                      to={`/complaints/${complaint.id}`}
                      className="inline-flex min-h-7 items-center rounded-sm underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {complaint.type.name}
                    </Link>
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
                    <Link
                      to={`/complaints?createdById=${complaint.createdBy.id}`}
                      className="inline-flex min-h-7 items-center rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {fullName(complaint.createdBy)}
                    </Link>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-xs tabular-nums">
                      {formatDate(complaint.createdAt)}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={statusBadgeTone(complaint.status)}>
                    {statusLabel(complaint.status)}
                  </Badge>
                  <Badge tone={priorityBadgeTone(complaint.priority)}>
                    {priorityLabel(complaint.priority)}
                  </Badge>
                  {overdueRow && <Badge tone="danger">Vencida</Badge>}
                </div>
              </div>

              <p className="mt-3 text-sm text-foreground">
                {truncate(complaint.description, 60)}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Asignado a:{' '}
                {complaint.assignedTo
                  ? fullName(complaint.assignedTo)
                  : 'Sin asignar'}{' '}
                · Vence: {complaint.dueAt ? formatDate(complaint.dueAt) : '-'}
              </p>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2">
                <button
                  type="button"
                  onClick={() => navigate(`/complaints/${complaint.id}`)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Eye size={16} aria-hidden="true" />
                  Ver
                </button>
                <RowActionsMenu
                  label={`queja de ${fullName(complaint.createdBy)}`}
                  actions={actionsFor(complaint)}
                />
              </div>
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
          summary={`Mostrando ${(page - 1) * limit + 1}–${Math.min(page * limit, meta.total)} de ${meta.total} quejas`}
        />
      )}
    </>
  );

  return (
    <div>
      <PageHeader
        title={isAll ? 'Quejas' : 'Mis quejas'}
        description={
          isAll
            ? 'Bandeja única de quejas ciudadanas para seguimiento y asignación.'
            : 'Quejas que tienes asignadas para atender.'
        }
      />

      {filterChips}

      <FilterBar
        search={
          <SearchField
            id="complaints-search"
            value={search}
            onChange={(value) => {
              setSearch(value);
              resetPage();
            }}
            placeholder="Buscar por descripción"
            label="Buscar quejas"
          />
        }
        filters={
          <>
            {!isAll && statusFilter}
            <Select
              aria-label="Prioridad"
              value={priority}
              onChange={(event) => {
                setPriority(event.target.value as Priority | '');
                resetPage();
              }}
              className="sm:w-52"
            >
              <option value="">Todas las prioridades</option>
              {PRIORITY_ORDER.map((value) => (
                <option key={value} value={value}>
                  {PRIORITY_LABELS[value]}
                </option>
              ))}
            </Select>
            {isAll && (
              <Select
                aria-label="Tipo de queja"
                value={typeId}
                onChange={(event) => {
                  setTypeId(event.target.value);
                  resetPage();
                }}
                className="sm:w-48"
              >
                <option value="">Todos los tipos</option>
                {(typesQuery.data ?? []).map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </Select>
            )}
          </>
        }
        secondary={
          <>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              {isAll && (
                <Select
                  aria-label="Asignado a"
                  value={assignedToId}
                  onChange={(event) => {
                    const next = event.target.value;
                    setAssignedToId(next);
                    if (next) setUnassigned(false);
                    resetPage();
                  }}
                  className="sm:w-48"
                >
                  <option value="">Todos los agentes</option>
                  {(workloadQuery.data ?? []).map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {fullName(agent)}
                    </option>
                  ))}
                </Select>
              )}

              {isAll && (
                <>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="complaints-from"
                      className="shrink-0 text-xs font-medium text-muted-foreground"
                    >
                      Desde
                    </label>
                    <Input
                      id="complaints-from"
                      type="date"
                      value={fromDate}
                      max={toDate || undefined}
                      onChange={(event) => {
                        setFromDate(event.target.value);
                        resetPage();
                      }}
                      className="sm:w-32"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="complaints-to"
                      className="shrink-0 text-xs font-medium text-muted-foreground"
                    >
                      Hasta
                    </label>
                    <Input
                      id="complaints-to"
                      type="date"
                      value={toDate}
                      min={fromDate || undefined}
                      onChange={(event) => {
                        setToDate(event.target.value);
                        resetPage();
                      }}
                      className="sm:w-32"
                    />
                  </div>
                </>
              )}
            </div>
            {meta || isAll ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:ml-auto">
                <UpdatedAgo timestamp={listQuery.dataUpdatedAt} />
                {isAll && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleExport()}
                    isLoading={exporting}
                    leftIcon={<Download size={15} aria-hidden="true" />}
                  >
                    Exportar CSV
                  </Button>
                )}
              </div>
            ) : null}
          </>
        }
      />

      {bulkBar}

      {listContent}

      {isAll && (
        <>
          <AssignModal
            open={Boolean(assignTarget)}
            complaint={assignTarget}
            onClose={() => setAssignTarget(null)}
            onAssigned={() => setAssignTarget(null)}
          />

          <ConfirmModal
            open={Boolean(unassignTarget)}
            title="Desasignar queja"
            message="La queja quedará sin asignar y el agente recibirá un aviso."
            confirmLabel="Desasignar"
            tone="primary"
            loading={unassignMutation.isPending}
            onConfirm={() => {
              if (unassignTarget) unassignMutation.mutate(unassignTarget.id);
            }}
            onCancel={() => setUnassignTarget(null)}
          />

          {isAdminRole(user?.role) && (
            <ConfirmModal
              open={Boolean(deleteTarget)}
              title="Eliminar queja"
              message="La queja dejará de aparecer en la bandeja. Esta acción no se puede deshacer desde el panel."
              confirmLabel="Eliminar"
              tone="danger"
              loading={deleteMutation.isPending}
              onConfirm={() => {
                if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
              }}
              onCancel={() => setDeleteTarget(null)}
            />
          )}
        </>
      )}

      {canBulk && (
        <>
          <BulkAssignModal
            open={bulkAssignOpen}
            ids={Array.from(selectedIds)}
            onClose={() => setBulkAssignOpen(false)}
            onDone={handleBulkAssigned}
          />

          <ConfirmModal
            open={bulkDeleteOpen}
            title="Eliminar quejas seleccionadas"
            message={`Se eliminarán ${selectedIds.size} queja(s) seleccionada(s). Esta acción no se puede deshacer desde el panel.`}
            confirmLabel="Eliminar"
            tone="danger"
            loading={bulkDeleteMutation.isPending}
            onConfirm={() =>
              bulkDeleteMutation.mutate(Array.from(selectedIds))
            }
            onCancel={() => {
              if (bulkDeleteMutation.isPending) return;
              setBulkDeleteOpen(false);
            }}
          />
        </>
      )}
    </div>
  );
}
