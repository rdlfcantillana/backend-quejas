import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { getSettings, updateSettings } from '@/api/settings';
import { ErrorState } from '@/components/shared/ErrorState';
import { Skeleton } from '@/components/shared/Skeleton';
import { UpdatedAgo } from '@/components/shared/UpdatedAgo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { PageHeader } from '@/components/ui/PageHeader';
import { getErrorMessage, getFieldErrors } from '@/lib/apiError';
import {
  ORG_NAME_MAX,
  validateSettingsInput,
  type SettingsErrors,
} from '@/lib/settings';
import type { Settings } from '@/types';

export function SettingsPage() {
  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: getSettings,
  });

  return (
    <div>
      <PageHeader
        title="Ajustes"
        description="Configura la identidad y el contacto de soporte de la entidad."
        actions={<UpdatedAgo timestamp={settingsQuery.dataUpdatedAt} />}
      />

      {settingsQuery.isLoading ? (
        <SettingsSkeleton />
      ) : settingsQuery.isError ? (
        <ErrorState
          title="No se pudieron cargar los ajustes"
          message="Revisa tu conexión e inténtalo de nuevo."
          onRetry={() => void settingsQuery.refetch()}
        />
      ) : settingsQuery.data ? (
        <SettingsForm
          key={`${settingsQuery.data.orgName}-${settingsQuery.data.supportEmail}`}
          initial={settingsQuery.data}
        />
      ) : null}
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="max-w-2xl overflow-hidden rounded-lg border border-border bg-card shadow-card"
    >
      <span className="sr-only">Cargando ajustes…</span>
      <div className="space-y-2 border-b border-border px-4 py-4 sm:px-6">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-64 max-w-full" />
      </div>
      <div className="space-y-5 px-4 py-5 sm:px-6">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-10 w-full rounded-md" />
          <Skeleton className="h-3 w-56 max-w-full" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-10 w-full rounded-md" />
          <Skeleton className="h-3 w-56 max-w-full" />
        </div>
      </div>
      <div className="flex justify-end border-t border-border bg-muted/40 px-4 py-3.5 sm:px-6">
        <Skeleton className="h-9 w-32 rounded-md" />
      </div>
    </div>
  );
}

function SettingsForm({ initial }: { initial: Settings }) {
  const queryClient = useQueryClient();
  const [orgName, setOrgName] = useState(initial.orgName);
  const [supportEmail, setSupportEmail] = useState(initial.supportEmail ?? '');
  const [errors, setErrors] = useState<SettingsErrors>({});
  const [formError, setFormError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      updateSettings({
        orgName: orgName.trim(),
        supportEmail: supportEmail.trim(),
      }),
    onSuccess: (updated) => {
      toast.success('Ajustes guardados');
      queryClient.setQueryData(['settings'], updated);
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
      setErrors({});
      setFormError('');
    },
    onError: (err) => {
      const fieldErrors: SettingsErrors = {};
      for (const item of getFieldErrors(err)) {
        if (item.field === 'orgName') fieldErrors.orgName = item.message;
        if (item.field === 'supportEmail') fieldErrors.supportEmail = item.message;
      }
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) {
        setFormError(getErrorMessage(err));
      }
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    const nextErrors = validateSettingsInput({ orgName, supportEmail });
    setErrors(nextErrors);
    setFormError('');
    if (nextErrors.orgName || nextErrors.supportEmail) return;
    mutation.mutate();
  };

  return (
    <Card className="max-w-2xl overflow-hidden">
      <div className="border-b border-border px-4 py-4 sm:px-6">
        <h2 className="font-display text-headline-sm text-foreground">
          Identidad de la entidad
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Estos datos se muestran en el panel y en la pantalla de inicio de sesión.
        </p>
      </div>
      <form onSubmit={handleSubmit} noValidate>
        <div className="space-y-5 px-4 py-5 sm:px-6">
          <FormField
            label="Nombre de la entidad"
            required
            error={errors.orgName}
            hint="Se muestra en el menú lateral y en la pantalla de inicio de sesión."
          >
            <Input
              type="text"
              maxLength={ORG_NAME_MAX}
              value={orgName}
              onChange={(event) => {
                setOrgName(event.target.value);
                setErrors((current) => ({ ...current, orgName: '' }));
              }}
              placeholder="Línea de Quejas"
            />
          </FormField>

          <FormField
            label="Correo de soporte"
            error={errors.supportEmail}
            hint="Opcional. Correo de contacto para la ciudadanía."
          >
            <Input
              type="email"
              value={supportEmail}
              onChange={(event) => {
                setSupportEmail(event.target.value);
                setErrors((current) => ({ ...current, supportEmail: '' }));
              }}
              placeholder="soporte@entidad.gob"
            />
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
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-border bg-muted/40 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs text-muted-foreground">
            Los cambios se aplican a todo el panel.
          </p>
          <div className="flex justify-end">
            <Button
              type="submit"
              isLoading={mutation.isPending}
              leftIcon={<Save size={15} aria-hidden="true" />}
            >
              Guardar ajustes
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
