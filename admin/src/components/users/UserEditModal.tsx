import { useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { updateUser, type UpdateUserInput } from '@/api/users';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import {
  OPEN_COMPLAINTS_CODE,
  getErrorCode,
  getErrorDetails,
  getErrorMessage,
  getFieldErrors,
} from '@/lib/apiError';
import { EMAIL_REGEX } from '@/lib/validation';
import { EMPLOYEE_ROLE_OPTIONS, ROLE_LABELS } from '@/lib/labels';
import { z } from '@/lib/zod';
import { useAuthStore } from '@/stores/auth.store';
import type { AdminUser, EmployeeRole } from '@/types';

const editUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener entre 2 y 60 caracteres')
    .max(60, 'El nombre debe tener entre 2 y 60 caracteres'),
  lastname: z
    .string()
    .trim()
    .min(2, 'El apellido debe tener entre 2 y 60 caracteres')
    .max(60, 'El apellido debe tener entre 2 y 60 caracteres'),
  email: z
    .string()
    .trim()
    .regex(EMAIL_REGEX, 'Ingresa un correo electrónico válido'),
  role: z.enum(['ADMIN', 'SUPPORT', 'SE', 'CIUDADANO']),
});

type EditUserValues = z.infer<typeof editUserSchema>;

const EDIT_FIELDS = [
  'name',
  'lastname',
  'email',
  'role',
] as const satisfies readonly (keyof EditUserValues)[];

const SELF_HINT = 'No puedes cambiar tu propio rol ni desactivar tu cuenta.';

export interface UserEditModalProps {
  open: boolean;
  user: AdminUser | null;
  onClose: () => void;
}

export function UserEditModal({ open, user, onClose }: UserEditModalProps) {
  if (!open || !user) return null;
  return <UserEditModalBody user={user} onClose={onClose} />;
}

function UserEditModalBody({
  user,
  onClose,
}: {
  user: AdminUser;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const isSelf = currentUser?.id === user.id;
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState('');
  const [openComplaints, setOpenComplaints] = useState<{
    userId: string;
    count: number;
  } | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EditUserValues>({
    resolver: zodResolver(editUserSchema),
    defaultValues: {
      name: user.name,
      lastname: user.lastname,
      email: user.email,
      role: user.role,
    },
  });

  const roleOptions =
    user.role === 'CIUDADANO'
      ? [
          { value: 'CIUDADANO', label: ROLE_LABELS.CIUDADANO },
          ...EMPLOYEE_ROLE_OPTIONS,
        ]
      : EMPLOYEE_ROLE_OPTIONS;

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const onSubmit = async (values: EditUserValues) => {
    setFormError('');
    setOpenComplaints(null);

    const payload: UpdateUserInput = {
      name: values.name,
      lastname: values.lastname,
      email: values.email,
    };
    if (!isSelf && values.role !== user.role) {
      payload.role = values.role as EmployeeRole;
    }

    try {
      await updateUser(user.id, payload, { silentError: true });
      toast.success('Usuario actualizado');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      if (payload.role !== undefined) {
        queryClient.invalidateQueries({ queryKey: ['complaints'] });
      }
      onClose();
    } catch (err) {
      if (getErrorCode(err) === OPEN_COMPLAINTS_CODE) {
        const count =
          getErrorDetails<{ count: number }>(err)?.count ?? 0;
        setOpenComplaints({ userId: user.id, count });
        return;
      }

      for (const fieldError of getFieldErrors(err)) {
        if ((EDIT_FIELDS as readonly string[]).includes(fieldError.field)) {
          setError(fieldError.field as keyof EditUserValues, {
            type: 'server',
            message: fieldError.message,
          });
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
      <Button type="submit" form={formId} isLoading={isSubmitting}>
        Guardar cambios
      </Button>
    </>
  );

  return (
    <Modal
      open
      onClose={handleClose}
      title="Editar usuario"
      description="Actualiza los datos de la cuenta."
      icon={<Pencil size={18} aria-hidden="true" />}
      iconTone="primary"
      size="lg"
      dismissible={!isSubmitting}
      footer={footer}
      submitOnModifier={() => formRef.current?.requestSubmit()}
    >
      <form
        ref={formRef}
        id={formId}
        onSubmit={(event: FormEvent<HTMLFormElement>) => void handleSubmit(onSubmit)(event)}
        noValidate
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nombre" required error={errors.name?.message}>
            <Input
              autoComplete="given-name"
              placeholder="Nombre"
              {...register('name')}
              error={Boolean(errors.name)}
            />
          </FormField>

          <FormField label="Apellido" required error={errors.lastname?.message}>
            <Input
              autoComplete="family-name"
              placeholder="Apellido"
              {...register('lastname')}
              error={Boolean(errors.lastname)}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Correo" required error={errors.email?.message}>
            <Input
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              {...register('email')}
              error={Boolean(errors.email)}
            />
          </FormField>

          <FormField
            label="Rol"
            required
            error={errors.role?.message}
            hint={isSelf ? SELF_HINT : undefined}
          >
            <Select
              {...register('role')}
              disabled={isSelf}
              error={Boolean(errors.role)}
            >
              {roleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        {openComplaints && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
          >
            <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <p>
              {`No se puede completar: este agente tiene ${openComplaints.count} queja(s) abierta(s). Reasígnalas antes de continuar.`}{' '}
              <Link
                to={`/complaints?assignedToId=${openComplaints.userId}`}
                className="underline"
              >
                Ver quejas del agente
              </Link>
            </p>
          </div>
        )}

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
