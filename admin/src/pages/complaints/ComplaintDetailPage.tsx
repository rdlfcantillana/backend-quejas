import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ExternalLink,
  MapPin,
  Send,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  addComplaintResponse,
  getComplaint,
  unassignComplaint,
  updateComplaintStatus,
} from '@/api/complaints';
import { AssignModal } from '@/components/complaints/AssignModal';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingState } from '@/components/shared/LoadingState';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { getErrorMessage, getFieldErrors } from '@/lib/apiError';
import {
  allowedStatusTransitions,
  canRespond,
  canUnassign,
} from '@/lib/complaints';
import { formatDateTime } from '@/lib/date';
import { fullName } from '@/lib/format';
import { statusBadgeTone, statusLabel } from '@/lib/labels';
import { canManageComplaints } from '@/lib/roles';
import { z } from '@/lib/zod';
import { useAuthStore } from '@/stores/auth.store';
import type { ComplaintStatus } from '@/types';

const responseSchema = z.object({
  response: z
    .string()
    .trim()
    .min(1, 'Escribe una respuesta')
    .max(2000, 'La respuesta no puede superar 2000 caracteres'),
});

function errorStatus(err: unknown): number | undefined {
  const candidate = err as
    | { response?: { status?: number } }
    | null
    | undefined;
  return candidate?.response?.status;
}

function transitionLabel(next: ComplaintStatus): string {
  if (next === 'EN_PROCESO') return 'Iniciar atención';
  if (next === 'REALIZADO') return 'Marcar como realizado';
  return statusLabel(next);
}

export function ComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const complaintId = id ?? '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const role = user?.role ?? null;
  const isSeUser = role === 'SE';
  const backPath = isSeUser ? '/my-complaints' : '/complaints';

  const [assignOpen, setAssignOpen] = useState(false);
  const [unassignOpen, setUnassignOpen] = useState(false);
  const [statusValue, setStatusValue] = useState('');
  const [statusError, setStatusError] = useState('');
  const [responseText, setResponseText] = useState('');
  const [responseError, setResponseError] = useState('');
  const [responseFormError, setResponseFormError] = useState('');

  const detailQuery = useQuery({
    queryKey: ['complaints', 'detail', id],
    queryFn: () => getComplaint(id as string),
    refetchInterval: 20_000,
    enabled: Boolean(id),
  });

  const statusMutation = useMutation({
    mutationFn: (next: ComplaintStatus) =>
      updateComplaintStatus(complaintId, next, { silentError: true }),
    onSuccess: () => {
      toast.success('Estado actualizado');
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      setStatusValue('');
      setStatusError('');
    },
    onError: (err) => {
      setStatusValue('');
      setStatusError(getErrorMessage(err));
    },
  });

  const unassignMutation = useMutation({
    mutationFn: (targetId: string) => unassignComplaint(targetId),
    onSuccess: () => {
      toast.success('Queja desasignada');
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      setUnassignOpen(false);
    },
  });

  const responseMutation = useMutation({
    mutationFn: (text: string) =>
      addComplaintResponse(complaintId, text, { silentError: true }),
    onSuccess: () => {
      toast.success('Respuesta enviada');
      setResponseText('');
      setResponseError('');
      setResponseFormError('');
      queryClient.invalidateQueries({
        queryKey: ['complaints', 'detail', id],
      });
    },
    onError: (err) => {
      const fieldError = getFieldErrors(err).find(
        (item) => item.field === 'response',
      );
      if (fieldError) {
        setResponseError(fieldError.message);
        setResponseFormError('');
      } else {
        setResponseFormError(getErrorMessage(err));
      }
    },
  });

  const complaint = detailQuery.data;

  const handleResponseSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResponseError('');
    setResponseFormError('');

    const parsed = responseSchema.safeParse({ response: responseText });
    if (!parsed.success) {
      setResponseError(
        parsed.error.issues[0]?.message ?? 'Escribe una respuesta',
      );
      return;
    }

    responseMutation.mutate(parsed.data.response);
  };

  const backLink = (
    <Link
      to={backPath}
      className="mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-primary underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
    >
      <ArrowLeft size={16} aria-hidden="true" />
      Volver
    </Link>
  );

  if (detailQuery.isLoading) {
    return (
      <div>
        {backLink}
        <PageHeader title="Detalle de la queja" />
        <LoadingState />
      </div>
    );
  }

  if (detailQuery.isError) {
    const status = errorStatus(detailQuery.error);
    const isNotAvailable = status === 403 || status === 404;

    return (
      <div>
        {backLink}
        <PageHeader title="Detalle de la queja" />
        {isNotAvailable ? (
          <ErrorState
            title="No encontramos esa queja"
            message="Puede que ya no esté disponible o que no tengas acceso."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate(backPath)}
              >
                Volver a la bandeja
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="No se pudo cargar la queja"
            message="Revisa tu conexión e inténtalo de nuevo."
            onRetry={() => void detailQuery.refetch()}
          />
        )}
      </div>
    );
  }

  if (!complaint) {
    return (
      <div>
        {backLink}
        <PageHeader title="Detalle de la queja" />
        <LoadingState />
      </div>
    );
  }

  const isAssignedSe = Boolean(
    role === 'SE' && complaint.assignedTo?.id === user?.id,
  );
  const transitions =
    role === 'ADMIN'
      ? allowedStatusTransitions(complaint.status, 'ADMIN', false)
      : allowedStatusTransitions(complaint.status, role, isAssignedSe);
  const canManage = canManageComplaints(role);
  const hasLocation =
    complaint.locationLat != null && complaint.locationLon != null;
  const canSendResponse = canRespond(
    complaint.status,
    role,
    isAssignedSe,
  );

  return (
    <div>
      {backLink}
      <PageHeader title="Detalle de la queja" />

      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusBadgeTone(complaint.status)}>
            {statusLabel(complaint.status)}
          </Badge>
          <Badge tone="neutral">{complaint.type.name}</Badge>
        </div>

        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <p>
            <span className="font-semibold text-foreground">Ciudadano:</span>{' '}
            <span className="text-muted-foreground">
              {fullName(complaint.createdBy)}
            </span>
          </p>
          <p>
            <span className="font-semibold text-foreground">Asignado a:</span>{' '}
            <span className="text-muted-foreground">
              {complaint.assignedTo
                ? fullName(complaint.assignedTo)
                : 'Sin asignar'}
            </span>
          </p>
          <p>
            <span className="font-semibold text-foreground">Creada:</span>{' '}
            <span className="text-muted-foreground">
              {formatDateTime(complaint.createdAt)}
            </span>
          </p>
          <p>
            <span className="font-semibold text-foreground">Actualizada:</span>{' '}
            <span className="text-muted-foreground">
              {formatDateTime(complaint.updatedAt)}
            </span>
          </p>
        </div>
      </Card>

      <Card className="mt-4 p-4 sm:p-6">
        <h2 className="font-display text-headline-sm text-foreground">
          Descripción
        </h2>
        <p className="mt-3 whitespace-pre-wrap break-words text-body-md leading-relaxed text-foreground">
          {complaint.description}
        </p>

        <div className="mt-5 border-t border-border pt-4">
          <h2 className="font-display text-headline-sm text-foreground">
            Ubicación
          </h2>
          {hasLocation ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="inline-flex items-center gap-1.5 tabular-nums text-foreground">
                <MapPin size={15} aria-hidden="true" className="text-muted-foreground" />
                {complaint.locationLat!.toFixed(6)},{' '}
                {complaint.locationLon!.toFixed(6)}
              </span>
              <a
                href={`https://www.openstreetmap.org/?mlat=${complaint.locationLat}&mlon=${complaint.locationLon}#map=17/${complaint.locationLat}/${complaint.locationLon}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-semibold text-primary underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
              >
                Ver en OpenStreetMap
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Sin ubicación registrada.
            </p>
          )}
        </div>
      </Card>

      {canManage && (
        <Card className="mt-4 p-4 sm:p-6">
          <h2 className="font-display text-headline-sm text-foreground">
            Asignación
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAssignOpen(true)}
              leftIcon={<UserPlus size={15} aria-hidden="true" />}
            >
              {complaint.assignedTo ? 'Reasignar' : 'Asignar'}
            </Button>
            {complaint.assignedTo && canUnassign(complaint.status) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setUnassignOpen(true)}
                leftIcon={<UserMinus size={15} aria-hidden="true" />}
              >
                Desasignar
              </Button>
            )}
          </div>
        </Card>
      )}

      {transitions.length > 0 && (
        <Card className="mt-4 p-4 sm:p-6">
          <h2 className="font-display text-headline-sm text-foreground">
            Estado
          </h2>

          {role === 'ADMIN' ? (
            <div className="mt-3 max-w-sm">
              <Select
                aria-label="Cambiar estado a…"
                value={statusValue}
                disabled={statusMutation.isPending}
                onChange={(event) => {
                  const next = event.target.value as ComplaintStatus | '';
                  if (!next) return;
                  setStatusValue(next);
                  setStatusError('');
                  statusMutation.mutate(next);
                }}
              >
                <option value="" disabled>
                  Cambiar estado a…
                </option>
                {transitions.map((next) => (
                  <option key={next} value={next}>
                    {statusLabel(next)}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {transitions.map((next) => (
                <Button
                  key={next}
                  size="sm"
                  onClick={() => {
                    setStatusError('');
                    statusMutation.mutate(next);
                  }}
                  isLoading={
                    statusMutation.isPending &&
                    statusMutation.variables === next
                  }
                  disabled={statusMutation.isPending}
                >
                  {transitionLabel(next)}
                </Button>
              ))}
            </div>
          )}

          {statusError && (
            <div
              role="alert"
              className="mt-3 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-sm font-medium text-destructive-strong"
            >
              {statusError}
            </div>
          )}
        </Card>
      )}

      <Card className="mt-4 p-4 sm:p-6">
        <h2 className="font-display text-headline-sm text-foreground">
          Respuestas
        </h2>

        {complaint.responses.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {'Aún no hay respuestas para esta queja.'}
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {complaint.responses.map((response, index) => (
              <li
                key={response.id ?? `${response.createdAt}-${index}`}
                className="rounded-md border border-border bg-surface-container-low p-3.5"
              >
                <p className="text-sm font-semibold text-foreground">
                  {fullName(response.createdBy)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDateTime(response.createdAt)}
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                  {response.response}
                </p>
              </li>
            ))}
          </ul>
        )}

        {canSendResponse && (
          <form
            onSubmit={handleResponseSubmit}
            noValidate
            className="mt-5 border-t border-border pt-4"
          >
            <FormField
              label="Respuesta"
              required
              error={responseError}
              hint="Al responder, la queja pasa a En proceso."
            >
              <Textarea
                maxLength={2000}
                rows={4}
                value={responseText}
                onChange={(event) => {
                  setResponseText(event.target.value);
                  setResponseError('');
                  setResponseFormError('');
                }}
                placeholder="Escribe una respuesta para la persona ciudadana"
              />
            </FormField>
            <p
              className="mt-1 text-right text-xs tabular-nums text-muted-foreground"
              aria-live="polite"
            >
              {responseText.length}/2000
            </p>

            {responseFormError && (
              <div
                role="alert"
                className="mt-3 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-sm font-medium text-destructive-strong"
              >
                {responseFormError}
              </div>
            )}

            <div className="mt-3 flex justify-end">
              <Button
                type="submit"
                isLoading={responseMutation.isPending}
                leftIcon={<Send size={15} aria-hidden="true" />}
              >
                {'Enviar respuesta'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {canManage && (
        <>
          <AssignModal
            open={assignOpen}
            complaint={complaint}
            onClose={() => setAssignOpen(false)}
            onAssigned={() => setAssignOpen(false)}
          />

          <ConfirmModal
            open={unassignOpen}
            title="Desasignar queja"
            message="La queja quedará sin asignar y el agente recibirá un aviso."
            confirmLabel="Desasignar"
            tone="primary"
            loading={unassignMutation.isPending}
            onConfirm={() => {
              unassignMutation.mutate(complaint.id);
            }}
            onCancel={() => setUnassignOpen(false)}
          />
        </>
      )}
    </div>
  );
}
