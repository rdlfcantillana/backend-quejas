import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Download, Eye, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  deleteComplaint,
  exportComplaintsCsv,
  getComplaintStats,
  getComplaintTypes,
  listAssignedComplaints,
  listComplaints,
  unassignComplaint,
} from '@/api/complaints';
import { getSeWorkload } from '@/api/users';
import { AssignModal } from '@/components/complaints/AssignModal';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { FilterBar, FilterCount, SearchField } from '@/components/shared/FilterBar';
import { LoadingState } from '@/components/shared/LoadingState';
import { Pagination } from '@/components/shared/Pagination';
import {
  RowActionsMenu,
  type RowAction,
} from '@/components/shared/RowActionsMenu';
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
import { canUnassign, dateRangeParams, exportFilename } from '@/lib/complaints';
import { formatDate } from '@/lib/date';
import { fullName, truncate } from '@/lib/format';
import { STATUS_LABELS, STATUS_ORDER, statusBadgeTone, statusLabel } from '@/lib/labels';
import { isAdminRole } from '@/lib/roles';
import type { ComplaintListItem, ComplaintListParams, ComplaintStatus } from '@/types';
import { useAuthStore } from '@/stores/auth.store';

interface ComplaintsPageProps {
  mode: 'all' | 'assigned';
}

const CHIP_LABELS: Record<ComplaintStatus, string> = {
  PENDIENTE: 'Pendientes',
  EN_PROCESO: 'En proceso',
  REALIZADO: 'Realizadas',
};

export function ComplaintsPage({ mode }: ComplaintsPageProps) {
  const isAll = mode === 'all';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const [searchParams] = useSearchParams();

  const { page, limit, handlePageChange, setPage } = usePagination();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [status, setStatus] = useState<ComplaintStatus | ''>('');
  const [typeId, setTypeId] = useState('');
  const [assignedToId, setAssignedToId] = useState(
    () => searchParams.get('assignedToId') ?? '',
  );
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [exporting, setExporting] = useState(false);

  const [assignTarget, setAssignTarget] = useState<ComplaintListItem | null>(null);
  const [unassignTarget, setUnassignTarget] = useState<ComplaintListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ComplaintListItem | null>(null);

  const params: ComplaintListParams = {
    page,
    limit,
    status: status || undefined,
    q: debouncedSearch.trim() || undefined,
  };
  if (isAll) {
    params.typeId = typeId || undefined;
    params.assignedToId = assignedToId || undefined;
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

  const meta = listQuery.data?.meta;
  const complaints = listQuery.data?.data ?? [];

  useEffect(() => {
    if (!meta) return;
    const lastPage = Math.max(meta.totalPages, 1);
    if (page > lastPage) setPage(lastPage);
  }, [meta, page, setPage]);

  const resetPage = () => setPage(1);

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
      disabled: complaint.status === 'REALIZADO',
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
      className="sm:w-44"
    >
      <option value="">Todos los estados</option>
      {STATUS_ORDER.map((value) => (
        <option key={value} value={value}>
          {STATUS_LABELS[value]}
        </option>
      ))}
    </Select>
  );

  const statusChips = isAll ? (
    <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por estado">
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
          count={statsQuery.data?.porEstado[value]}
          onClick={() => {
            setStatus(value);
            resetPage();
          }}
        >
          {CHIP_LABELS[value]}
        </FilterChip>
      ))}
    </div>
  ) : null;

  const listContent = listQuery.isLoading ? (
    <LoadingState />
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
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Descripción</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Ciudadano</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Asignado a</TableHead>
              <TableHead>Fecha</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {complaints.map((complaint) => (
              <TableRow key={complaint.id}>
                <TableCell className="max-w-[18rem] truncate" title={complaint.description}>
                  {truncate(complaint.description, 60)}
                </TableCell>
                <TableCell>{complaint.type.name}</TableCell>
                <TableCell>{fullName(complaint.createdBy)}</TableCell>
                <TableCell>
                  <Badge tone={statusBadgeTone(complaint.status)}>
                    {statusLabel(complaint.status)}
                  </Badge>
                </TableCell>
                <TableCell>
                  {complaint.assignedTo ? fullName(complaint.assignedTo) : 'Sin asignar'}
                </TableCell>
                <TableCell>{formatDate(complaint.createdAt)}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end">
                    <RowActionsMenu
                      label={`queja de ${fullName(complaint.createdBy)}`}
                      actions={actionsFor(complaint)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-3 md:hidden">
        {complaints.map((complaint) => (
          <Card key={complaint.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{complaint.type.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {fullName(complaint.createdBy)} · {formatDate(complaint.createdAt)}
                </p>
              </div>
              <Badge tone={statusBadgeTone(complaint.status)}>
                {statusLabel(complaint.status)}
              </Badge>
            </div>

            <p className="mt-3 text-sm text-foreground">{truncate(complaint.description, 60)}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              Asignado a: {complaint.assignedTo ? fullName(complaint.assignedTo) : 'Sin asignar'}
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
        ))}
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

      {statusChips}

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
            {statusFilter}
            {isAll && (
              <>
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

                <Select
                  aria-label="Asignado a"
                  value={assignedToId}
                  onChange={(event) => {
                    setAssignedToId(event.target.value);
                    resetPage();
                  }}
                  className="sm:w-52"
                >
                  <option value="">Todos los asignados</option>
                  {(workloadQuery.data ?? []).map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {fullName(agent)}
                    </option>
                  ))}
                </Select>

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
                    className="sm:w-40"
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
                    className="sm:w-40"
                  />
                </div>
              </>
            )}
          </>
        }
        trailing={
          meta || isAll ? (
            <>
              {meta && <FilterCount>{meta.total} quejas</FilterCount>}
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
            </>
          ) : undefined
        }
      />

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
    </div>
  );
}
