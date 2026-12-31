import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowRight, Megaphone } from 'lucide-react';
import { authApi } from '@/api/auth';
import { ForgotPasswordDialog } from '@/components/auth/ForgotPasswordDialog';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { getErrorMessage, getFieldErrors } from '@/lib/apiError';
import { useOrgName } from '@/hooks/useOrgName';
import { homePathForRole } from '@/lib/roles';
import { z } from '@/lib/zod';
import { useAuthStore } from '@/stores/auth.store';

const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Ingresa tu correo o CI'),
  password: z.string().min(1, 'Ingresa tu contraseña'),
});

type LoginForm = z.infer<typeof loginSchema>;

const ROLES = [
  { title: 'Mesa de ayuda', detail: 'Registro y seguimiento de quejas ciudadanas.' },
  { title: 'Agentes SE', detail: 'Atención y respuesta de las quejas asignadas.' },
  { title: 'Administración', detail: 'Usuarios, tipos de queja y auditoría.' },
];

export function LoginPage() {
  const navigate = useNavigate();
  const orgName = useOrgName();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [formError, setFormError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  useEffect(() => {
    document.title = `Inicia sesión · ${orgName}`;
  }, [orgName]);

  const onSubmit = async (values: LoginForm) => {
    setFormError('');
    try {
      const session = await authApi.login({
        identifier: values.identifier,
        password: values.password,
      });
      setAuth(session.user, session.accessToken);

      if (session.user.mustChangePassword) {
        navigate('/profile', { replace: true });
        return;
      }

      navigate(homePathForRole(session.user.role), { replace: true });
    } catch (err) {
      for (const fieldError of getFieldErrors(err)) {
        if (fieldError.field === 'identifier' || fieldError.field === 'password') {
          setError(fieldError.field, { type: 'server', message: fieldError.message });
        }
      }
      setFormError(getErrorMessage(err));
    }
  };

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between bg-primary px-10 py-10 text-primary-foreground dark:bg-primary-soft dark:text-primary-soft-foreground lg:flex lg:px-12 lg:py-12">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary-foreground/12 dark:bg-primary-soft-foreground/12">
            <Megaphone size={19} aria-hidden="true" />
          </span>
          <span>
            <span className="block font-display text-xl font-bold leading-none tracking-tight">
              {orgName}
            </span>
            <span className="mt-1 block text-[0.8125rem] text-primary-foreground/75 dark:text-primary-soft-foreground/75">
              Panel administrativo
            </span>
          </span>
        </div>

        <div className="py-10">
          <h2 className="max-w-[17ch] text-balance font-display text-[2.5rem] font-extrabold leading-[1.08] tracking-[-0.03em]">
            Cada queja ciudadana con su expediente en orden.
          </h2>
          <p className="mt-5 max-w-[42ch] text-[0.9375rem] leading-relaxed text-primary-foreground/80 dark:text-primary-soft-foreground/80">
            Registra, asigna y responde las quejas de la ciudadanía desde una bandeja
            compartida entre la mesa de ayuda y los agentes.
          </p>
        </div>

        <div className="border-t border-primary-foreground/20 pt-6 dark:border-primary-soft-foreground/20">
          <dl className="grid grid-cols-3 gap-6">
            {ROLES.map((role) => (
              <div key={role.title}>
                <dt className="text-sm font-semibold">{role.title}</dt>
                <dd className="mt-1.5 text-[0.8125rem] leading-snug text-primary-foreground/75 dark:text-primary-soft-foreground/75">
                  {role.detail}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-xs text-primary-foreground/65 dark:text-primary-soft-foreground/65">
            Acceso exclusivo para personal autorizado.
          </p>
        </div>
      </aside>

      <main className="page-enter flex min-h-dvh flex-col px-5 py-6 sm:px-8 sm:py-8 lg:px-14">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 lg:hidden">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Megaphone size={17} aria-hidden="true" />
            </span>
            <span className="font-display text-base font-bold leading-none tracking-tight text-foreground">
              {orgName}
            </span>
          </div>
          <p className="hidden font-mono text-xs font-medium text-muted-foreground lg:block">
            Acceso administrativo
          </p>
          <ThemeToggle />
        </header>

        <div className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <div className="w-full max-w-[26rem]">
            <h1 className="text-balance font-display text-headline-lg text-foreground">
              Inicia sesión
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Panel administrativo de {orgName}
            </p>

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-4">
              <FormField label="Correo o CI" error={errors.identifier?.message}>
                <Input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  placeholder="correo@quejas.local o 12345678"
                  error={Boolean(errors.identifier)}
                  {...register('identifier')}
                />
              </FormField>

              <FormField label="Contraseña" error={errors.password?.message}>
                <PasswordInput
                  autoComplete="current-password"
                  placeholder="••••••••"
                  error={Boolean(errors.password)}
                  {...register('password')}
                />
              </FormField>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2.5 text-sm font-medium text-destructive-strong"
                >
                  <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <Button
                type="submit"
                className="mt-1 w-full"
                isLoading={isSubmitting}
                rightIcon={<ArrowRight size={16} aria-hidden="true" />}
              >
                {isSubmitting ? 'Entrando…' : 'Iniciar sesión'}
              </Button>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="inline-flex min-h-11 items-center rounded-sm px-2 text-sm font-semibold text-primary underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>

      <ForgotPasswordDialog open={forgotOpen} onClose={() => setForgotOpen(false)} />
    </div>
  );
}
