import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ban, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { cancelComplaint } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { getErrorMessage, getFieldErrors } from '@/lib/apiError';
import {
  CANCEL_REASON_LABELS,
  CANCEL_REASON_ORDER,
} from '@/lib/labels';
import type { CancelReason } from '@/types';

interface CancelComplaintModalProps {
  open: boolean;
  complaint: { id: string } | null;
  onClose: () => void;
  onCancelled: () => void;
}

export function CancelComplaintModal({
  open,
  complaint,
  onClose,
  onCancelled,
}: CancelComplaintModalProps) {
  if (!open || !complaint) return null;
  return (
    <CancelComplaintModalBody
      complaintId={complaint.id}
      onClose={onClose}
      onCancelled={onCancelled}
    />
  );
}

function CancelComplaintModalBody({
  complaintId,
  onClose,
  onCancelled,
}: {
  complaintId: string;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<CancelReason | ''>('');
  const [note, setNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      cancelComplaint(
        complaintId,
        {
          reason: reason as CancelReason,
          ...(note.trim() ? { note: note.trim() } : {}),
        },
        { silentError: true },
      ),
    onSuccess: () => {
      toast.success('Queja anulada');
      void queryClient.invalidateQueries({ queryKey: ['complaints'] });
      void queryClient.invalidateQueries({
        queryKey: ['complaint', complaintId],
      });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
      onCancelled();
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
    if (!reason) {
      errors.reason = 'Selecciona un motivo de anulación';
    }
    if (note.trim().length > 500) {
      errors.note = 'La nota no puede superar 500 caracteres';
    }
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;
    mutation.mutate();
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title="Anular queja"
      description="Cierre administrativo sin proceder. La queja no se elimina."
      icon={<Ban size={18} aria-hidden="true" />}
      iconTone="danger"
      size="md"
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={pending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="cancel-complaint-form"
            variant="destructive"
            isLoading={pending}
            disabled={pending}
          >
            Anular queja
          </Button>
        </>
      }
    >
      <form
        id="cancel-complaint-form"
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4"
      >
        <div
          role="note"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
        >
          <TriangleAlert
            size={16}
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <p>La queja quedará anulada y no contará para SLA ni métricas. No se puede deshacer.</p>
        </div>

        <FormField label="Motivo" required error={fieldErrors.reason}>
          <Select
            value={reason}
            onChange={(event) => {
              setReason(event.target.value as CancelReason | '');
              setFieldErrors((current) => ({ ...current, reason: '' }));
              setFormError('');
            }}
          >
            <option value="">Selecciona un motivo</option>
            {CANCEL_REASON_ORDER.map((value) => (
              <option key={value} value={value}>
                {CANCEL_REASON_LABELS[value]}
              </option>
            ))}
          </Select>
        </FormField>

        <div>
          <FormField label="Nota (opcional)" error={fieldErrors.note}>
            <Textarea
              rows={3}
              maxLength={500}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setFieldErrors((current) => ({ ...current, note: '' }));
                setFormError('');
              }}
              placeholder="Detalle adicional sobre la anulación"
            />
          </FormField>
          <p
            className="mt-1 text-right text-xs tabular-nums text-muted-foreground"
            aria-live="polite"
          >
            {note.length}/500
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
          >
            <TriangleAlert
              size={16}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            <span>{formError}</span>
          </div>
        )}
      </form>
    </Modal>
  );
}
