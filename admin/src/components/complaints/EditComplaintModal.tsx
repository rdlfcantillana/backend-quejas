import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import {
  editComplaint,
  getComplaintTypes,
} from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { ErrorState } from '@/components/shared/ErrorState';
import { getErrorMessage, getFieldErrors } from '@/lib/apiError';
import { PRIORITY_LABELS, PRIORITY_ORDER } from '@/lib/labels';
import type { ComplaintDetail, Priority } from '@/types';

interface EditComplaintModalProps {
  open: boolean;
  complaint: ComplaintDetail | null;
  onClose: () => void;
  onSaved: () => void;
}

export function EditComplaintModal({
  open,
  complaint,
  onClose,
  onSaved,
}: EditComplaintModalProps) {
  if (!open || !complaint) return null;
  return (
    <EditComplaintModalBody
      complaint={complaint}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function EditComplaintModalBody({
  complaint,
  onClose,
  onSaved,
}: {
  complaint: ComplaintDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [description, setDescription] = useState(complaint.description);
  const [typeId, setTypeId] = useState(complaint.type.id);
  const [priority, setPriority] = useState<Priority>(
    complaint.priority ?? 'MEDIA',
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const typesQuery = useQuery({
    queryKey: ['complaint-types', 'list', false],
    queryFn: () => getComplaintTypes(false),
  });

  const mutation = useMutation({
    mutationFn: () =>
      editComplaint(
        complaint.id,
        { description: description.trim(), typeId, priority },
        { silentError: true },
      ),
    onSuccess: () => {
      toast.success('Queja actualizada');
      void queryClient.invalidateQueries({ queryKey: ['complaints'] });
      void queryClient.invalidateQueries({ queryKey: ['complaint', complaint.id] });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
      onSaved();
      onClose();
    },
    onError: (err) => {
      const errors: Record<string, string> = {};
      for (const item of getFieldErrors(err)) {
        errors[item.field] = item.message;
      }
      setFieldErrors(errors);
      if (Object.keys(errors).length === 0) {
        setFormError(getErrorMessage(err));
      }
    },
  });

  const pending = mutation.isPending;
  const types = typesQuery.data ?? [];

  const handleClose = () => {
    if (pending) return;
    setFormError('');
    setFieldErrors({});
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const errors: Record<string, string> = {};
    const trimmed = description.trim();
    if (trimmed.length < 10) {
      errors.description = 'La descripción debe tener al menos 10 caracteres';
    } else if (trimmed.length > 2000) {
      errors.description = 'La descripción no puede superar 2000 caracteres';
    }
    if (!typeId) errors.typeId = 'Selecciona un tipo de queja';
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;
    mutation.mutate();
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title="Editar queja"
      description="Actualiza la descripción, el tipo o la prioridad."
      icon={<Pencil size={18} aria-hidden="true" />}
      iconTone="primary"
      size="lg"
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={pending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="edit-complaint-form"
            isLoading={pending}
            disabled={typesQuery.isLoading || typesQuery.isError}
          >
            Guardar cambios
          </Button>
        </>
      }
    >
      <form
        id="edit-complaint-form"
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4"
      >
        <FormField
          label="Descripción"
          required
          error={fieldErrors.description}
        >
          <Textarea
            rows={5}
            maxLength={2000}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              setFieldErrors((current) => ({ ...current, description: '' }));
            }}
            placeholder="Describe la queja"
          />
        </FormField>
        <p className="text-right text-xs tabular-nums text-muted-foreground">
          {description.length}/2000
        </p>

        {typesQuery.isLoading ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Cargando tipos de queja…
          </p>
        ) : typesQuery.isError ? (
          <ErrorState
            title="No se pudieron cargar los tipos"
            message="Revisa tu conexión e inténtalo de nuevo."
            onRetry={() => void typesQuery.refetch()}
          />
        ) : (
          <FormField label="Tipo de queja" required error={fieldErrors.typeId}>
            <Select
              value={typeId}
              onChange={(event) => {
                setTypeId(event.target.value);
                setFieldErrors((current) => ({ ...current, typeId: '' }));
              }}
            >
              {!types.some((type) => type.id === typeId) && (
                <option value={typeId}>{complaint.type.name}</option>
              )}
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}

        <FormField label="Prioridad" required error={fieldErrors.priority}>
          <Select
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value as Priority);
              setFieldErrors((current) => ({ ...current, priority: '' }));
            }}
          >
            {PRIORITY_ORDER.map((value) => (
              <option key={value} value={value}>
                {PRIORITY_LABELS[value]}
              </option>
            ))}
          </Select>
        </FormField>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
          >
            <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </form>
    </Modal>
  );
}
