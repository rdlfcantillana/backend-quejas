import { useId, useRef, useState, type FormEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Copy, RefreshCw, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { createUser } from '@/api/users';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Select } from '@/components/ui/Select';
import { getErrorMessage, getFieldErrors } from '@/lib/apiError';
import { cn } from '@/lib/cn';
import { EMPLOYEE_ROLE_OPTIONS } from '@/lib/labels';
import {
  EMAIL_REGEX,
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
  getPasswordChecks,
  isPasswordValid,
  isValidCi,
} from '@/lib/validation';
import { z } from '@/lib/zod';
import type { EmployeeRole } from '@/types';

const userFormSchema = z.object({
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
  ci: z
    .string()
    .trim()
    .refine(isValidCi, 'La CI debe tener entre 5 y 10 dígitos'),
  email: z
    .string()
    .trim()
    .regex(EMAIL_REGEX, 'Ingresa un correo electrónico válido'),
  role: z.enum(['ADMIN', 'SUPPORT', 'SE']),
  password: z
    .string()
    .min(1, 'Genera o escribe una contraseña')
    .refine(isPasswordValid, PASSWORD_POLICY_MESSAGE),
});

type UserFormValues = z.infer<typeof userFormSchema>;

const FORM_FIELDS = [
  'name',
  'lastname',
  'ci',
  'email',
  'role',
  'password',
] as const satisfies readonly (keyof UserFormValues)[];

const DEFAULT_VALUES: UserFormValues = {
  name: '',
  lastname: '',
  ci: '',
  email: '',
  role: 'SE' as EmployeeRole,
  password: '',
};

export interface UserFormModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  generatePassword: () => string;
}

export function UserFormModal({
  open,
  onClose,
  onCreated,
  generatePassword,
}: UserFormModalProps) {
  if (!open) return null;
  return (
    <UserFormModalBody
      onClose={onClose}
      onCreated={onCreated}
      generatePassword={generatePassword}
    />
  );
}

function UserFormModalBody({
  onClose,
  onCreated,
  generatePassword,
}: {
  onClose: () => void;
  onCreated: () => void;
  generatePassword: () => string;
}) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const password = useWatch({ control, name: 'password' }) ?? '';
  const checks = getPasswordChecks(password);
  const requirements = [
    { key: 'length', label: `Al menos ${PASSWORD_MIN_LENGTH} caracteres`, ok: checks.length },
    { key: 'upper', label: 'Una mayúscula', ok: checks.upper },
    { key: 'lower', label: 'Una minúscula', ok: checks.lower },
    { key: 'number', label: 'Un número', ok: checks.number },
    { key: 'symbol', label: 'Un símbolo', ok: checks.symbol },
  ];

  const handleGenerate = () => {
    setValue('password', generatePassword(), {
      shouldValidate: true,
      shouldDirty: true,
    });
    setFormError('');
  };

  const handleCopy = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      toast.success('Contraseña copiada');
    } catch {
      toast.error('No se pudo copiar la contraseña');
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const onSubmit = async (values: UserFormValues) => {
    setFormError('');
    try {
      await createUser(values, { silentError: true });
      onCreated();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      for (const fieldError of fieldErrors) {
        if (
          (FORM_FIELDS as readonly string[]).includes(fieldError.field)
        ) {
          setError(fieldError.field as keyof UserFormValues, {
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
      <Button
        type="submit"
        form={formId}
        isLoading={isSubmitting}
      >
        Crear empleado
      </Button>
    </>
  );

  return (
    <Modal
      open
      onClose={handleClose}
      title="Nuevo empleado"
      description="Crea una cuenta de acceso para un integrante del equipo."
      icon={<UserPlus size={18} aria-hidden="true" />}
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
          <FormField label="CI" required error={errors.ci?.message}>
            <Input
              inputMode="numeric"
              autoComplete="off"
              maxLength={10}
              placeholder="12345678"
              {...register('ci')}
              error={Boolean(errors.ci)}
            />
          </FormField>

          <FormField label="Correo" required error={errors.email?.message}>
            <Input
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="persona@quejas.local"
              {...register('email')}
              error={Boolean(errors.email)}
            />
          </FormField>
        </div>

        <FormField label="Rol" required error={errors.role?.message}>
          <Select {...register('role')} error={Boolean(errors.role)}>
            {EMPLOYEE_ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </FormField>

        <div>
          <FormField
            label="Contraseña inicial"
            required
            error={errors.password?.message}
          >
            <PasswordInput
              autoComplete="new-password"
              placeholder="Genera o escribe una contraseña"
              {...register('password')}
              error={Boolean(errors.password)}
            />
          </FormField>

          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleGenerate}
              leftIcon={<RefreshCw size={14} aria-hidden="true" />}
            >
              Generar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopy()}
              disabled={!password}
              leftIcon={<Copy size={14} aria-hidden="true" />}
            >
              Copiar
            </Button>
          </div>

          <ul
            className="mt-2 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2"
            aria-label="Requisitos de la contraseña"
          >
            {requirements.map((requirement) => (
              <li
                key={requirement.key}
                className={cn(
                  'flex items-center gap-1.5',
                  requirement.ok
                    ? 'text-success-foreground'
                    : 'text-muted-foreground',
                )}
              >
                {requirement.ok ? (
                  <Check size={13} aria-hidden="true" className="shrink-0" />
                ) : (
                  <X size={13} aria-hidden="true" className="shrink-0" />
                )}
                <span>{requirement.label}</span>
                <span className="sr-only">
                  {requirement.ok ? ': cumple' : ': pendiente'}
                </span>
              </li>
            ))}
          </ul>

          <p className="mt-2 text-xs text-muted-foreground">
            La persona deberá cambiar esta contraseña al iniciar sesión.
          </p>
        </div>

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
