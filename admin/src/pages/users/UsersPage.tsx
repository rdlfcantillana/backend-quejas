import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ClipboardList,
  Download,
  KeyRound,
  LogOut,
  Pencil,
  RotateCcw,
  Trash2,
  TriangleAlert,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  deleteUser,
  exportUsersCsv,
  forcePasswordChange,
  listUsers,
  restoreUser,
  revokeUserSessions,
  updateUser,
} from '@/api/users';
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
import { UserEditModal } from '@/components/users/UserEditModal';
import { UserFormModal } from '@/components/users/UserFormModal';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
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
  OPEN_COMPLAINTS_CODE,
  getErrorCode,
  getErrorDetails,
  getErrorMessage,
} from '@/lib/apiError';
import { exportUsersFilename } from '@/lib/complaints';
import { formatDate, formatDateTime } from '@/lib/date';
import { triggerBlobDownload } from '@/lib/download';
import { fullName } from '@/lib/format';
import { ROLE_LABELS, roleLabel } from '@/lib/labels';
import { generateInitialPassword } from '@/lib/validation';
import type { UserFilterParams, UserStatusFilter } from '@/lib/users';
import { useAuthStore } from '@/stores/auth.store';
import type { AdminUser, Role } from '@/types';

const COMPLAINTS_BY_AGENT_PATH = '/complaints?assignedToId=';
const COMPLAINTS_BY_CITIZEN_PATH = '/complaints?createdById=';
const SELF_HINT = 'No puedes cambiar tu propio rol ni desactivar tu cuenta.';

const ROLE_FILTER_OPTIONS: { value: Role; label: string }[] = [
  { value: 'ADMIN', label: ROLE_LABELS.ADMIN },
  { value: 'SUPPORT', label: ROLE_LABELS.SUPPORT },
  { value: 'SE', label: ROLE_LABELS.SE },
  { value: 'CIUDADANO', label: ROLE_LABELS.CIUDADANO },
];

type ModalError =
  | { type: 'open'; userId: string; count: number }
  | { type: 'generic'; message: string };

function toModalError(err: unknown, userId: string): ModalError {
  if (getErrorCode(err) === OPEN_COMPLAINTS_CODE) {
    const count = getErrorDetails<{ count: number }>(err)?.count ?? 0;
    return { type: 'open', userId, count };
  }
  return { type: 'generic', message: getErrorMessage(err) };
}

function accountState(user: AdminUser): {
  label: string;
  tone: BadgeTone;
} {
  if (user.deletedAt) return { label: 'Eliminado', tone: 'danger' };
  if (user.isActive) return { label: 'Activo', tone: 'success' };
  return { label: 'Inactivo', tone: 'neutral' };
}

function OpenComplaintsMessage({
  userId,
  count,
}: {
  userId: string;
  count: number;
}) {
  return (
    <>
      {`No se puede completar: este agente tiene ${count} queja(s) abierta(s). Reasígnalas antes de continuar.`}{' '}
      <Link
        to={`${COMPLAINTS_BY_AGENT_PATH}${userId}`}
        className="underline"
      >
        Ver quejas del agente
      </Link>
    </>
  );
}

function modalErrorContent(error: ModalError | null) {
  if (!error) return undefined;
  if (error.type === 'open') {
    return (
      <OpenComplaintsMessage userId={error.userId} count={error.count} />
    );
  }
  return error.message;
}

export function UsersPage() {
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get('q') ?? '';
  return <UsersPageContent key={initialSearch} initialSearch={initialSearch} />;
}

function UsersPageContent({ initialSearch }: { initialSearch: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);

  const { page, limit, handlePageChange, setPage } = usePagination();
  const [search, setSearch] = useState(initialSearch);
  const debouncedSearch = useDebouncedValue(search, 250);
  const [roleFilter, setRoleFilter] = useState<Role | ''>('');
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>('');

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUser | null>(
    null,
  );
  const [restoreTarget, setRestoreTarget] = useState<AdminUser | null>(null);
  const [forceTarget, setForceTarget] = useState<AdminUser | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminUser | null>(null);
  const [exporting, setExporting] = useState(false);
  const [deleteError, setDeleteError] = useState<ModalError | null>(null);
  const [deactivateError, setDeactivateError] = useState<ModalError | null>(
    null,
  );
  const [pageActionError, setPageActionError] = useState<ModalError | null>(
    null,
  );

  const filters: UserFilterParams = {
    page,
    limit,
    q: debouncedSearch.trim() || undefined,
    role: roleFilter || undefined,
    status: statusFilter || undefined,
  };

  const listQuery = useQuery({
    queryKey: ['users', 'list', filters],
    queryFn: () => listUsers(filters),
    placeholderData: keepPreviousData,
  });

  const meta = listQuery.data?.meta;
  const users = listQuery.data?.data ?? [];

  useEffect(() => {
    if (!meta) return;
    const lastPage = Math.max(meta.totalPages, 1);
    if (page > lastPage) setPage(lastPage);
  }, [meta, page, setPage]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteUser(id, { silentError: true }),
    onSuccess: () => {
      toast.success('Usuario eliminado');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setDeleteTarget(null);
      setDeleteError(null);
    },
    onError: (err, id) => setDeleteError(toModalError(err, id)),
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) =>
      updateUser(id, { isActive: false }, { silentError: true }),
    onSuccess: () => {
      toast.success('Usuario desactivado');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setDeactivateTarget(null);
      setDeactivateError(null);
    },
    onError: (err, id) => setDeactivateError(toModalError(err, id)),
  });

  const activateMutation = useMutation({
    mutationFn: (id: string) =>
      updateUser(id, { isActive: true }, { silentError: true }),
    onSuccess: () => {
      toast.success('Usuario activado');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setPageActionError(null);
    },
    onError: (err, id) => setPageActionError(toModalError(err, id)),
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => restoreUser(id),
    onSuccess: () => {
      toast.success('Cuenta restaurada');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setRestoreTarget(null);
    },
  });

  const forceMutation = useMutation({
    mutationFn: (id: string) =>
      forcePasswordChange(id, { silentError: true }),
    onSuccess: () => {
      toast.success('Cambio de contraseña obligatorio activado');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setForceTarget(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => revokeUserSessions(id, { silentError: true }),
    onSuccess: () => {
      toast.success('Sesiones cerradas');
      setRevokeTarget(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const resetPage = () => setPage(1);

  const handleExportUsers = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await exportUsersCsv(filters);
      triggerBlobDownload(blob, exportUsersFilename());
      toast.success('Usuarios exportados');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const actionsFor = (row: AdminUser): RowAction[] => {
    const isSelf = user?.id === row.id;
    const actions: RowAction[] = [];

    if (row.deletedAt) {
      actions.push({
        id: 'restore',
        label: 'Restaurar',
        icon: RotateCcw,
        onSelect: () => setRestoreTarget(row),
      });
      actions.push({
        id: 'citizen-complaints',
        label: 'Ver quejas',
        icon: ClipboardList,
        onSelect: () => navigate(`${COMPLAINTS_BY_CITIZEN_PATH}${row.id}`),
      });
      if (row.role === 'SE') {
        actions.push({
          id: 'complaints',
          label: 'Ver quejas asignadas',
          icon: ClipboardList,
          onSelect: () =>
            navigate(`${COMPLAINTS_BY_AGENT_PATH}${row.id}`),
        });
      }
      return actions;
    }

    actions.push({
      id: 'edit',
      label: 'Editar',
      icon: Pencil,
      onSelect: () => setEditTarget(row),
    });

    actions.push({
      id: 'citizen-complaints',
      label: 'Ver quejas',
      icon: ClipboardList,
      onSelect: () => navigate(`${COMPLAINTS_BY_CITIZEN_PATH}${row.id}`),
    });

    if (isSelf) {
      actions.push({
        id: 'deactivate',
        label: 'Desactivar',
        icon: UserX,
        onSelect: () => undefined,
        disabled: true,
        hint: SELF_HINT,
      });
    } else if (row.isActive) {
      actions.push({
        id: 'deactivate',
        label: 'Desactivar',
        icon: UserX,
        onSelect: () => {
          setDeactivateError(null);
          setDeactivateTarget(row);
        },
      });
    } else {
      actions.push({
        id: 'activate',
        label: 'Activar',
        icon: UserCheck,
        onSelect: () => {
          setPageActionError(null);
          activateMutation.mutate(row.id);
        },
      });
    }

    if (row.role === 'SE') {
      actions.push({
        id: 'complaints',
        label: 'Ver quejas asignadas',
        icon: ClipboardList,
        onSelect: () => navigate(`${COMPLAINTS_BY_AGENT_PATH}${row.id}`),
      });
    }

    actions.push({
      id: 'force-password',
      label: 'Forzar cambio de contraseña',
      icon: KeyRound,
      disabled: isSelf,
      hint: isSelf
        ? 'No puedes forzar el cambio de contraseña de tu propia cuenta.'
        : undefined,
      onSelect: () => {
        if (isSelf) return;
        setForceTarget(row);
      },
    });

    actions.push({
      id: 'revoke-sessions',
      label: 'Cerrar sesiones',
      icon: LogOut,
      onSelect: () => setRevokeTarget(row),
    });

    actions.push({
      id: 'delete',
      label: 'Eliminar',
      icon: Trash2,
      tone: 'danger',
      disabled: isSelf,
      hint: isSelf ? SELF_HINT : undefined,
      onSelect: () => {
        if (isSelf) return;
        setDeleteError(null);
        setDeleteTarget(row);
      },
    });

    return actions;
  };

  const listContent = listQuery.isLoading ? (
    <>
      <TableSkeleton className="hidden lg:block" rows={6} columns={6} />
      <CardListSkeleton items={4} />
    </>
  ) : listQuery.isError ? (
    <ErrorState
      title="No se pudieron cargar los usuarios"
      message="Revisa tu conexión e inténtalo de nuevo."
      onRetry={() => void listQuery.refetch()}
    />
  ) : users.length === 0 ? (
    <EmptyState
      title="No hay usuarios"
      description="Ajusta los filtros o intenta con otra búsqueda."
    />
  ) : (
    <>
      <div className="hidden lg:block">
        <Table>
          <TableHeader sticky>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>CI</TableHead>
              <TableHead>Correo</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Último acceso</TableHead>
              <TableHead className="hidden 2xl:table-cell">Creado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((row) => {
              const state = accountState(row);
              return (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">
                    {fullName(row)}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{row.ci}</TableCell>
                  <TableCell className="max-w-[15rem] truncate text-muted-foreground">
                    {row.email}
                  </TableCell>
                  <TableCell>
                    <Badge tone="primary">{roleLabel(row.role)}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge tone={state.tone}>{state.label}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.lastLoginAt ? formatDateTime(row.lastLoginAt) : '-'}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-muted-foreground 2xl:table-cell">
                    {formatDate(row.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end">
                      <RowActionsMenu
                        label={`usuario ${fullName(row)}`}
                        actions={actionsFor(row)}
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
        {users.map((row) => {
          const state = accountState(row);
          return (
            <Card key={row.id} className="p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-foreground">
                    {fullName(row)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    CI: {row.ci}
                  </p>
                  <p className="mt-0.5 break-all text-xs text-muted-foreground">
                    {row.email}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={state.tone}>{state.label}</Badge>
                  <Badge tone="primary">{roleLabel(row.role)}</Badge>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2">
                <p className="font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                  Creado: {formatDate(row.createdAt)} · Último acceso:{' '}
                  {row.lastLoginAt ? formatDateTime(row.lastLoginAt) : '—'}
                </p>
                <RowActionsMenu
                  label={`usuario ${fullName(row)}`}
                  actions={actionsFor(row)}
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
          summary={`Mostrando ${(page - 1) * limit + 1}–${Math.min(page * limit, meta.total)} de ${meta.total} usuarios`}
        />
      )}
    </>
  );

  return (
    <div>
      <PageHeader
        title="Usuarios"
        description="Gestiona las cuentas de acceso al panel administrativo."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => void handleExportUsers()}
              isLoading={exporting}
              leftIcon={<Download size={16} aria-hidden="true" />}
            >
              Exportar usuarios CSV
            </Button>
            <Button
              onClick={() => setCreateOpen(true)}
              leftIcon={<UserPlus size={16} aria-hidden="true" />}
            >
              {'Nuevo empleado'}
            </Button>
          </>
        }
      />

      <FilterBar
        search={
          <SearchField
            id="users-search"
            value={search}
            onChange={(value) => {
              setSearch(value);
              resetPage();
            }}
            placeholder="Nombre, CI o correo"
            label="Buscar usuarios"
          />
        }
        filters={
          <>
            <Select
              aria-label="Rol"
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value as Role | '');
                resetPage();
              }}
              className="sm:w-44"
            >
              <option value="">Todos los roles</option>
              {ROLE_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Estado"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as UserStatusFilter);
                resetPage();
              }}
              className="sm:w-48"
            >
              <option value="">Todos los estados</option>
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
              <option value="deleted">Eliminados</option>
            </Select>
          </>
        }
      />

      {pageActionError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
        >
          <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p>
            {pageActionError.type === 'open' ? (
              <OpenComplaintsMessage
                userId={pageActionError.userId}
                count={pageActionError.count}
              />
            ) : (
              pageActionError.message
            )}
          </p>
        </div>
      )}

      {listContent}

      <UserFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          toast.success('Empleado creado');
          queryClient.invalidateQueries({ queryKey: ['users'] });
          setCreateOpen(false);
        }}
        generatePassword={generateInitialPassword}
      />

      <UserEditModal
        open={Boolean(editTarget)}
        user={editTarget}
        onClose={() => setEditTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Eliminar usuario"
        message="La cuenta se marcará como eliminada y no podrá iniciar sesión. Podrás restaurarla después."
        confirmLabel="Eliminar"
        tone="danger"
        loading={deleteMutation.isPending}
        error={modalErrorContent(deleteError)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        onCancel={() => {
          if (deleteMutation.isPending) return;
          setDeleteTarget(null);
          setDeleteError(null);
        }}
      />

      <ConfirmModal
        open={Boolean(deactivateTarget)}
        title="Desactivar usuario"
        message="La cuenta dejará de estar activa y no podrá iniciar sesión hasta que la actives de nuevo."
        confirmLabel="Desactivar"
        tone="primary"
        loading={deactivateMutation.isPending}
        error={modalErrorContent(deactivateError)}
        onConfirm={() => {
          if (deactivateTarget) deactivateMutation.mutate(deactivateTarget.id);
        }}
        onCancel={() => {
          if (deactivateMutation.isPending) return;
          setDeactivateTarget(null);
          setDeactivateError(null);
        }}
      />

      <ConfirmModal
        open={Boolean(restoreTarget)}
        title="Restaurar cuenta"
        message="La cuenta volverá a estar activa y podrá iniciar sesión con su contraseña actual."
        confirmLabel="Restaurar"
        tone="primary"
        loading={restoreMutation.isPending}
        onConfirm={() => {
          if (restoreTarget) restoreMutation.mutate(restoreTarget.id);
        }}
        onCancel={() => {
          if (restoreMutation.isPending) return;
          setRestoreTarget(null);
        }}
      />

      <ConfirmModal
        open={Boolean(forceTarget)}
        title="Forzar cambio de contraseña"
        message={`La persona ${forceTarget ? fullName(forceTarget) : ''} deberá cambiar su contraseña en su próximo inicio de sesión y se cerrarán sus sesiones activas.`}
        confirmLabel="Forzar cambio"
        tone="primary"
        loading={forceMutation.isPending}
        onConfirm={() => {
          if (forceTarget) forceMutation.mutate(forceTarget.id);
        }}
        onCancel={() => {
          if (forceMutation.isPending) return;
          setForceTarget(null);
        }}
      />

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Cerrar sesiones"
        message={`Se cerrarán todas las sesiones activas de ${revokeTarget ? fullName(revokeTarget) : ''}.`}
        confirmLabel="Cerrar sesiones"
        tone="primary"
        loading={revokeMutation.isPending}
        onConfirm={() => {
          if (revokeTarget) revokeMutation.mutate(revokeTarget.id);
        }}
        onCancel={() => {
          if (revokeMutation.isPending) return;
          setRevokeTarget(null);
        }}
      />
    </div>
  );
}
