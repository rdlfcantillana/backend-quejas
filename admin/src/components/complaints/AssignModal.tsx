import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TriangleAlert, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { assignComplaint } from '@/api/complaints';
import { getSeWorkload } from '@/api/users';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingState } from '@/components/shared/LoadingState';
import { getErrorMessage } from '@/lib/apiError';
import { fullName } from '@/lib/format';

interface AssignModalComplaint {
  id: string;
  assignedTo?: { id: string; name: string; lastname: string } | null;
}

interface AssignModalProps {
  open: boolean;
  complaint: AssignModalComplaint | null;
  onClose: () => void;
  onAssigned: () => void;
}

export function AssignModal({ open, complaint, onClose, onAssigned }: AssignModalProps) {
  if (!open || !complaint) return null;

  return (
    <AssignModalBody
      complaint={complaint}
      onClose={onClose}
      onAssigned={onAssigned}
    />
  );
}

interface AssignModalBodyProps {
  complaint: AssignModalComplaint;
  onClose: () => void;
  onAssigned: () => void;
}

function AssignModalBody({ complaint, onClose, onAssigned }: AssignModalBodyProps) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState(complaint.assignedTo?.id ?? '');
  const [error, setError] = useState('');

  const workloadQuery = useQuery({
    queryKey: ['users', 'se-workload'],
    queryFn: getSeWorkload,
  });

  const mutation = useMutation({
    mutationFn: (input: { id: string; assignedToId: string }) =>
      assignComplaint(input.id, input.assignedToId, { silentError: true }),
    onSuccess: () => {
      toast.success('Queja asignada');
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      onAssigned();
      onClose();
    },
    onError: (err) => {
      setError(getErrorMessage(err));
    },
  });

  const agents = workloadQuery.data ?? [];
  const pending = mutation.isPending;

  const handleClose = () => {
    if (pending) return;
    setError('');
    onClose();
  };

  const handleAssign = () => {
    if (!selectedId || pending) return;
    setError('');
    mutation.mutate({ id: complaint.id, assignedToId: selectedId });
  };

  const footer = (
    <>
      <Button variant="secondary" onClick={handleClose} disabled={pending}>
        Cancelar
      </Button>
      <Button
        onClick={handleAssign}
        isLoading={pending}
        disabled={!selectedId || agents.length === 0}
      >
        Asignar
      </Button>
    </>
  );

  return (
    <Modal
      open
      onClose={handleClose}
      title="Asignar queja"
      description="Selecciona al agente SE que atenderá la queja."
      icon={<UserPlus size={18} aria-hidden="true" />}
      iconTone="primary"
      size="md"
      dismissible={!pending}
      footer={footer}
    >
      {workloadQuery.isLoading ? (
        <LoadingState />
      ) : workloadQuery.isError ? (
        <ErrorState
          title="No se pudieron cargar los agentes"
          message="Revisa tu conexión e inténtalo de nuevo."
          onRetry={() => void workloadQuery.refetch()}
        />
      ) : agents.length === 0 ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-border bg-muted px-3.5 py-3 text-sm text-muted-foreground"
        >
          <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p>No hay agentes SE activos.</p>
        </div>
      ) : (
        <fieldset className="space-y-2">
          <legend className="sr-only">Agentes SE disponibles</legend>
          {agents.map((agent) => {
            const openCount = agent.counts.PENDIENTE + agent.counts.EN_PROCESO;
            const checked = selectedId === agent.id;
            return (
              <label
                key={agent.id}
                className={
                  checked
                    ? 'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-primary bg-primary-soft px-3.5 py-3 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring motion-reduce:transition-none'
                    : 'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-border bg-card px-3.5 py-3 transition-colors hover:bg-surface-container-low focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring motion-reduce:transition-none'
                }
              >
                <input
                  type="radio"
                  name="assignee"
                  value={agent.id}
                  checked={checked}
                  onChange={() => {
                    setSelectedId(agent.id);
                    setError('');
                  }}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">
                    {fullName(agent)}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Pendientes: {agent.counts.PENDIENTE} · En proceso: {agent.counts.EN_PROCESO} ·
                    Abiertas: {openCount}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
      )}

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
