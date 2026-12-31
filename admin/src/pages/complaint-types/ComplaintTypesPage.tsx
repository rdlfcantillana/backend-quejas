import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power, PowerOff, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  deleteComplaintType,
  getComplaintTypes,
  updateComplaintType,
} from '@/api/complaints';
import { ComplaintTypeFormModal } from '@/components/complaints/ComplaintTypeFormModal';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import {
  CardListSkeleton,
  TableSkeleton,
} from '@/components/shared/TableSkeleton';
import {
  RowActionsMenu,
  type RowAction,
} from '@/components/shared/RowActionsMenu';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { getErrorMessage } from '@/lib/apiError';
import type { ComplaintType } from '@/types';

const DELETE_CONFLICT_FALLBACK =
  'Este tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.';

function conflictMessage(err: unknown): string {
  const response = (
    err as {
      response?: {
        data?: { message?: unknown; error?: { message?: unknown } };
      };
    }
  )?.response;
  const raw = response?.data?.error?.message ?? response?.data?.message;
  if (typeof raw === 'string' && raw.trim() !== '') return raw.trim();
  return DELETE_CONFLICT_FALLBACK;
}

function typeActive(type: ComplaintType): boolean {
  return type.active !== false;
}

export function ComplaintTypesPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ComplaintType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ComplaintType | null>(null);
  const [deleteError, setDeleteError] = useState('');

  const typesQuery = useQuery({
    queryKey: ['complaint-types', 'all'],
    queryFn: () => getComplaintTypes(true),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['complaint-types'] });
    queryClient.invalidateQueries({ queryKey: ['complaints'] });
  };

  const toggleMutation = useMutation({
    mutationFn: (type: ComplaintType) =>
      updateComplaintType(
        type.id,
        { active: !typeActive(type) },
        { silentError: true },
      ),
    onSuccess: (_data, type) => {
      toast.success(typeActive(type) ? 'Tipo desactivado' : 'Tipo activado');
      invalidateAll();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      deleteComplaintType(id, { silentError: true }),
    onSuccess: () => {
      toast.success('Tipo eliminado');
      invalidateAll();
      setDeleteTarget(null);
      setDeleteError('');
    },
    onError: (err) => {
      const message = conflictMessage(err);
      setDeleteError(message);
      toast.error(message);
    },
  });

  const actionsFor = (row: ComplaintType): RowAction[] => {
    const active = typeActive(row);
    return [
      {
        id: 'rename',
        label: 'Renombrar',
        icon: Pencil,
        onSelect: () => setRenameTarget(row),
      },
      {
        id: 'toggle',
        label: active ? 'Desactivar' : 'Activar',
        icon: active ? PowerOff : Power,
        onSelect: () => toggleMutation.mutate(row),
      },
      {
        id: 'delete',
        label: 'Eliminar',
        icon: Trash2,
        tone: 'danger',
        onSelect: () => {
          setDeleteError('');
          setDeleteTarget(row);
        },
      },
    ];
  };

  const types = typesQuery.data ?? [];

  const content = typesQuery.isLoading ? (
    <>
      <TableSkeleton className="hidden md:block" rows={5} columns={3} />
      <CardListSkeleton items={4} className="md:hidden" />
    </>
  ) : typesQuery.isError ? (
    <ErrorState
      title="No se pudieron cargar los tipos de queja"
      message="Revisa tu conexión e inténtalo de nuevo."
      onRetry={() => void typesQuery.refetch()}
    />
  ) : types.length === 0 ? (
    <EmptyState
      title="No hay tipos de queja"
      description="Crea el primer tipo para clasificar las quejas."
    />
  ) : (
    <>
      <div className="hidden md:block">
        <Table>
          <TableHeader sticky>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {types.map((row) => {
              const active = typeActive(row);
              return (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell>
                    <Badge tone={active ? 'success' : 'neutral'}>
                      {active ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end">
                      <RowActionsMenu
                        label={`tipo ${row.name}`}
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

      <div className="space-y-3 md:hidden">
        {types.map((row) => {
          const active = typeActive(row);
          return (
            <Card key={row.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 break-words text-sm font-semibold text-foreground">
                  {row.name}
                </p>
                <Badge tone={active ? 'success' : 'neutral'}>
                  {active ? 'Activo' : 'Inactivo'}
                </Badge>
              </div>
              <div className="mt-3 flex items-center justify-end border-t border-border pt-2">
                <RowActionsMenu
                  label={`tipo ${row.name}`}
                  actions={actionsFor(row)}
                />
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );

  return (
    <div>
      <PageHeader
        title="Tipos de queja"
        description="Administra las categorías disponibles para clasificar las quejas."
        actions={
          <Button
            onClick={() => setCreateOpen(true)}
            leftIcon={<Plus size={16} aria-hidden="true" />}
          >
            {'Nuevo tipo'}
          </Button>
        }
      />

      {content}

      <ComplaintTypeFormModal
        open={createOpen}
        complaintType={null}
        onClose={() => setCreateOpen(false)}
      />

      <ComplaintTypeFormModal
        open={Boolean(renameTarget)}
        complaintType={renameTarget}
        onClose={() => setRenameTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Eliminar tipo de queja"
        message="El tipo dejará de estar disponible para nuevas quejas."
        confirmLabel="Eliminar"
        tone="danger"
        loading={deleteMutation.isPending}
        error={deleteError || undefined}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        onCancel={() => {
          if (deleteMutation.isPending) return;
          setDeleteTarget(null);
          setDeleteError('');
        }}
      />
    </div>
  );
}
