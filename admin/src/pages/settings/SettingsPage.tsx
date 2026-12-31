import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { getSettings, updateSettings } from '@/api/settings';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingState } from '@/components/shared/LoadingState';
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
        <LoadingState />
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
    <Card className="max-w-2xl p-4 sm:p-6">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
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

        <div className="flex justify-end">
          <Button
            type="submit"
            isLoading={mutation.isPending}
            leftIcon={<Save size={15} aria-hidden="true" />}
          >
            Guardar ajustes
          </Button>
        </div>
      </form>
    </Card>
  );
}
