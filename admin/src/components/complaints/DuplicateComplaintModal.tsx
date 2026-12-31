import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { duplicateComplaint, listComplaints } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingState } from '@/components/shared/LoadingState';
import { SearchField } from '@/components/shared/FilterBar';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { getErrorMessage } from '@/lib/apiError';
import { formatDate } from '@/lib/date';
import { fullName, truncate } from '@/lib/format';
import { priorityBadgeTone, priorityLabel, statusBadgeTone, statusLabel } from '@/lib/labels';
import { Badge } from '@/components/ui/Badge';

interface DuplicateComplaintModalProps {
  open: boolean;
  complaintId: string;
  onClose: () => void;
  onDuplicated: () => void;
}

export function DuplicateComplaintModal({
  open,
  complaintId,
  onClose,
  onDuplicated,
}: DuplicateComplaintModalProps) {
  if (!open) return null;
  return (
    <DuplicateComplaintModalBody
      complaintId={complaintId}
      onClose={onClose}
      onDuplicated={onDuplicated}
    />
  );
}

function DuplicateComplaintModalBody({
  complaintId,
  onClose,
  onDuplicated,
}: {
  complaintId: string;
  onClose: () => void;
  onDuplicated: () => void;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);

  const resultsQuery = useQuery({
    queryKey: ['complaints', 'list', 'duplicate-search', debouncedSearch.trim()],
    queryFn: () =>
      listComplaints({
        page: 1,
        limit: 8,
        q: debouncedSearch.trim() || undefined,
      }),
  });

  const mutation = useMutation({
    mutationFn: (duplicateOfId: string) =>
      duplicateComplaint(complaintId, duplicateOfId, { silentError: true }),
    onSuccess: () => {
      toast.success('Queja marcada como duplicada');
      void queryClient.invalidateQueries({ queryKey: ['complaints'] });
      void queryClient.invalidateQueries({ queryKey: ['complaint', complaintId] });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
      onDuplicated();
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const pending = mutation.isPending;
  const results = (resultsQuery.data?.data ?? []).filter(
    (item) => item.id !== complaintId,
  );

  const handleClose = () => {
    if (pending) return;
    setError('');
    onClose();
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title="Marcar como duplicada"
      description="Selecciona la queja original. Esta queja pasará a estado Realizado."
      icon={<Copy size={18} aria-hidden="true" />}
      iconTone="primary"
      size="lg"
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={pending}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              if (!selectedId || pending) return;
              setError('');
              mutation.mutate(selectedId);
            }}
            isLoading={pending}
            disabled={!selectedId}
          >
            Marcar como duplicada
          </Button>
        </>
      }
    >
      <SearchField
        id="duplicate-search"
        value={search}
        onChange={(value) => {
          setSearch(value);
          setSelectedId('');
        }}
        placeholder="Buscar queja por descripción"
        label="Buscar queja original"
      />

      <div className="mt-4 max-h-80 overflow-y-auto" aria-live="polite">
        {resultsQuery.isLoading ? (
          <LoadingState />
        ) : resultsQuery.isError ? (
          <ErrorState
            title="No se pudieron cargar las quejas"
            message="Revisa tu conexión e inténtalo de nuevo."
            onRetry={() => void resultsQuery.refetch()}
          />
        ) : results.length === 0 ? (
          <EmptyState
            title="Sin resultados"
            description="Prueba con otra búsqueda o escribe menos texto."
          />
        ) : (
          <fieldset className="space-y-2">
            <legend className="sr-only">Quejas candidatas como original</legend>
            {results.map((item) => {
              const checked = selectedId === item.id;
              return (
                <label
                  key={item.id}
                  className={
                    checked
                      ? 'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-primary bg-primary-soft px-3.5 py-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring'
                      : 'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-border bg-card px-3.5 py-3 hover:bg-surface-container-low focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring'
                  }
                >
                  <input
                    type="radio"
                    name="duplicate-target"
                    value={item.id}
                    checked={checked}
                    onChange={() => {
                      setSelectedId(item.id);
                      setError('');
                    }}
                    className="mt-1 size-4 shrink-0 accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-foreground">
                      {truncate(item.description, 120)}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <Badge tone={statusBadgeTone(item.status)}>
                        {statusLabel(item.status)}
                      </Badge>
                      <Badge tone={priorityBadgeTone(item.priority)}>
                        {priorityLabel(item.priority)}
                      </Badge>
                      <span>{fullName(item.createdBy)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(item.createdAt)}</span>
                    </span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
        >
          <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </Modal>
  );
}
