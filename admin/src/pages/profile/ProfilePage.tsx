import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Save } from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '@/api/auth';
import { ChangePasswordModal } from '@/components/auth/ChangePasswordModal';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { PageHeader } from '@/components/ui/PageHeader';
import { getErrorMessage, getFieldErrors } from '@/lib/apiError';
import { EMAIL_REGEX } from '@/lib/validation';
import { z } from '@/lib/zod';
import { useAuthStore } from '@/stores/auth.store';

const profileSchema = z.object({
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
});

type ProfileValues = z.infer<typeof profileSchema>;

const PROFILE_FIELDS = [
  'name',
  'lastname',
  'email',
] as const satisfies readonly (keyof ProfileValues)[];

export function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState('');
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const forced = Boolean(user?.mustChangePassword);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name ?? '',
      lastname: user?.lastname ?? '',
      email: user?.email ?? '',
    },
  });

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: authApi.getMe,
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!meQuery.data) return;
    setUser(meQuery.data);
    reset({
      name: meQuery.data.name,
      lastname: meQuery.data.lastname,
      email: meQuery.data.email,
    });
  }, [meQuery.data, setUser, reset]);

  const onSubmit = async (values: ProfileValues) => {
    setFormError('');
    try {
      const updated = await authApi.updateMe({
        name: values.name,
        lastname: values.lastname,
        email: values.email,
      });
      setUser(updated);
      queryClient.setQueryData(['auth', 'me'], updated);
      reset({
        name: updated.name,
        lastname: updated.lastname,
        email: updated.email,
      });
      toast.success('Datos actualizados');
    } catch (err) {
      for (const fieldError of getFieldErrors(err)) {
        if ((PROFILE_FIELDS as readonly string[]).includes(fieldError.field)) {
          setError(fieldError.field as keyof ProfileValues, {
            type: 'server',
            message: fieldError.message,
          });
        }
      }
      setFormError(getErrorMessage(err));
    }
  };

  const passwordCard = (
    <Card>
      <CardHeader>
        <CardTitle>Cambiar contraseña</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-body-md leading-relaxed text-muted-foreground">
          Necesitarás tu contraseña actual para definir una nueva. La contraseña
          nunca se guarda en este dispositivo.
        </p>
        <Button
          variant="secondary"
          onClick={() => setChangePasswordOpen(true)}
          leftIcon={<KeyRound size={16} aria-hidden="true" />}
        >
          Cambiar contraseña
        </Button>
      </CardContent>
    </Card>
  );

  if (forced) {
    return (
      <div>
        <PageHeader title="Mi perfil" />
        <div className="max-w-xl">{passwordCard}</div>
        <ChangePasswordModal open forced onClose={() => {}} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Mi perfil"
        description="Actualiza tus datos personales y la contraseña de tu cuenta."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Datos personales</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              ref={formRef}
              onSubmit={(event: FormEvent<HTMLFormElement>) =>
                void handleSubmit(onSubmit)(event)
              }
              noValidate
              className="space-y-4"
            >
              <FormField label="Nombre" required error={errors.name?.message}>
                <Input
                  autoComplete="given-name"
                  placeholder="Nombre"
                  {...register('name')}
                  error={Boolean(errors.name)}
                />
              </FormField>

              <FormField
                label="Apellido"
                required
                error={errors.lastname?.message}
              >
                <Input
                  autoComplete="family-name"
                  placeholder="Apellido"
                  {...register('lastname')}
                  error={Boolean(errors.lastname)}
                />
              </FormField>

              <FormField label="Correo" required error={errors.email?.message}>
                <Input
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="correo@ejemplo.com"
                  {...register('email')}
                  error={Boolean(errors.email)}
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

              <div className="flex justify-end">
                <Button
                  type="submit"
                  isLoading={isSubmitting}
                  leftIcon={<Save size={16} aria-hidden="true" />}
                >
                  Guardar cambios
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {passwordCard}
      </div>

      <ChangePasswordModal
        open={changePasswordOpen}
        forced={false}
        onClose={() => setChangePasswordOpen(false)}
      />
    </div>
  );
}
