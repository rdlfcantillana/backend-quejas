import { useRef, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  createComplaintType,
  updateComplaintType,
} from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import {
  getErrorMessage,
  getFieldErrors,
} from '@/lib/apiError';
import { z } from '@/lib/zod';
import type { ComplaintType } from '@/types';

const typeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(60, 'Máximo 60 caracteres'),
});

type TypeFormValues = z.infer<typeof typeSchema>;

export interface ComplaintTypeFormModalProps {
  open: boolean;
  complaintType: ComplaintType | null;
  onClose: () => void;
}

export function ComplaintTypeFormModal({
  open,
  complaintType,
  onClose,
}: ComplaintTypeFormModalProps) {
  if (!open) return null;
  return (
    <ComplaintTypeFormModalBody
      key={complaintType ? `edit-${complaintType.id}` : 'create'}
      complaintType={complaintType}
      onClose={onClose}
    />
  );
}

function ComplaintTypeFormModalBody({
  complaintType,
  onClose,
}: {
  complaintType: ComplaintType | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState('');
  const isEdit = Boolean(complaintType);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TypeFormValues>({
    resolver: zodResolver(typeSchema),
    defaultValues: { name: complaintType?.name ?? '' },
  });

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const onSubmit = async (values: TypeFormValues) => {
    setFormError('');
    try {
      if (complaintType) {
        await updateComplaintType(
          complaintType.id,
          { name: values.name },
          { silentError: true },
        );
        toast.success('Tipo actualizado');
      } else {
        await createComplaintType(values.name, { silentError: true });
        toast.success('Tipo creado');
      }
      queryClient.invalidateQueries({ queryKey: ['complaint-types'] });
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      onClose();
    } catch (err) {
      for (const fieldError of getFieldErrors(err)) {
        if (fieldError.field === 'name') {
          setError('name', { type: 'server', message: fieldError.message });
        }
      }
      setFormError(getErrorMessage(err));
    }
  };

  const footer = (
    <>
      <Button variant="secondary" onClick={handleClose} disabled={isSubmitting}>
        Cancelar
      </Button>
      <Button type="submit" form="complaint-type-form" isLoading={isSubmitting}>
        {isEdit ? 'Guardar cambios' : 'Crear tipo'}
      </Button>
    </>
  );

  return (
    <Modal
      open
      onClose={handleClose}
      title={isEdit ? 'Renombrar tipo de queja' : 'Nuevo tipo de queja'}
      description={
        isEdit
          ? 'Actualiza el nombre visible para los ciudadanos y el panel.'
          : 'El tipo estará disponible de inmediato para clasificar quejas.'
      }
      icon={
        isEdit ? (
          <Pencil size={18} aria-hidden="true" />
        ) : (
          <Plus size={18} aria-hidden="true" />
        )
      }
      iconTone="primary"
      size="sm"
      dismissible={!isSubmitting}
      footer={footer}
      submitOnModifier={() => formRef.current?.requestSubmit()}
    >
      <form
        ref={formRef}
        id="complaint-type-form"
        onSubmit={(event: FormEvent<HTMLFormElement>) =>
          void handleSubmit(onSubmit)(event)
        }
        noValidate
        className="space-y-4"
      >
        <FormField label="Nombre" required error={errors.name?.message}>
          <Input
            autoComplete="off"
            placeholder="Nombre del tipo"
            {...register('name')}
            error={Boolean(errors.name)}
          />
        </FormField>

        {formError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
          >
            {formError}
          </div>
        )}
      </form>
    </Modal>
  );
}
