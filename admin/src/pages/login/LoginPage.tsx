import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Megaphone,
  ShieldCheck,
} from 'lucide-react';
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

const HIGHLIGHTS = [
  'Bandeja única de quejas ciudadanas.',
  'Asignación y respuestas para el equipo de atención.',
  'Acceso por rol para administración, soporte y agentes SE.',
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
    document.title = `Inicia sesión — ${orgName}`;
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
    <div className="grid min-h-dvh bg-background lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between gap-12 overflow-hidden bg-primary px-10 py-12 text-primary-foreground dark:bg-primary-soft dark:text-primary-soft-foreground lg:flex lg:px-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full border border-primary-foreground/15 dark:border-primary-soft-foreground/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 -top-6 size-64 rounded-full border border-primary-foreground/15 dark:border-primary-soft-foreground/15"
        />

        <div className="relative flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/15 dark:bg-primary-soft-foreground/15">
            <Megaphone size={22} aria-hidden="true" />
          </span>
          <span>
            <span className="block font-display text-2xl font-extrabold leading-none tracking-tight">
              {orgName}
            </span>
            <span className="mt-1.5 block text-sm text-primary-foreground/80 dark:text-primary-soft-foreground/80">
              Panel administrativo
            </span>
          </span>
        </div>

        <div className="relative">
          <p className="inline-flex items-center rounded-full border border-primary-foreground/20 px-3 py-1.5 text-label-caps uppercase text-primary-foreground/80 dark:border-primary-soft-foreground/20 dark:text-primary-soft-foreground/80">
            Gestión de quejas ciudadanas
          </p>
          <h2 className="mt-5 max-w-[15ch] text-balance font-display text-headline-xl">
            Atención clara para cada queja.
          </h2>
          <p className="mt-5 max-w-sm text-body-md leading-relaxed text-primary-foreground/80 dark:text-primary-soft-foreground/80">
            Registra, asigna y da seguimiento a las quejas de la ciudadanía desde un solo lugar.
          </p>
          <ul className="mt-8 space-y-3">
            {HIGHLIGHTS.map((highlight) => (
              <li key={highlight} className="flex items-start gap-2.5 text-sm">
                <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-foreground/15 dark:bg-primary-soft-foreground/15">
                  <Check size={13} aria-hidden="true" />
                </span>
                <span className="text-primary-foreground/80 dark:text-primary-soft-foreground/80">
                  {highlight}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-sm text-primary-foreground/70 dark:text-primary-soft-foreground/70">
          Acceso exclusivo para personal autorizado.
        </p>
      </aside>

      <main className="page-enter flex min-h-dvh flex-col px-5 py-6 sm:px-8 sm:py-8 lg:px-12">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 lg:hidden">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Megaphone size={18} aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold leading-none tracking-tight text-foreground">
              {orgName}
            </span>
          </div>
          <p className="hidden text-label-caps uppercase tracking-[0.14em] text-muted-foreground lg:block">
            Acceso administrativo
          </p>
          <ThemeToggle />
        </header>

        <div className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <div className="w-full max-w-md">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-label-caps uppercase text-primary-soft-foreground">
              <ShieldCheck size={14} aria-hidden="true" />
              Personal autorizado
            </span>
            <h1 className="mt-4 text-balance font-display text-headline-xl text-foreground">
              Inicia sesión
            </h1>
            <p className="mt-2.5 max-w-md text-body-md text-muted-foreground">
              Panel administrativo de {orgName}
            </p>

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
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
                  className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
                >
                  <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                isLoading={isSubmitting}
                rightIcon={<ArrowRight size={17} aria-hidden="true" />}
              >
                {isSubmitting ? 'Entrando…' : 'Iniciar sesión'}
              </Button>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-primary underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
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
