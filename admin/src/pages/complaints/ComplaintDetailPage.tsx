import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Copy,
  ExternalLink,
  MapPin,
  Pencil,
  Send,
  Star,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  addComplaintResponse,
  assignComplaint,
  editComplaint,
  getComplaint,
  getComplaintHistory,
  getComplaintMessages,
  unassignComplaint,
  updateComplaintStatus,
} from '@/api/complaints';
import { listResponseTemplates } from '@/api/responseTemplates';
import { getSeWorkload } from '@/api/users';
import { AssignModal } from '@/components/complaints/AssignModal';
import { DuplicateComplaintModal } from '@/components/complaints/DuplicateComplaintModal';
import { EditComplaintModal } from '@/components/complaints/EditComplaintModal';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingState } from '@/components/shared/LoadingState';
import { UpdatedAgo } from '@/components/shared/UpdatedAgo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { getErrorMessage, getFieldErrors } from '@/lib/apiError';
import { auditDescription } from '@/lib/audit';
import {
  allowedStatusTransitions,
  canRespond,
  canUnassign,
  formatSla,
  isOverdue,
  pickLeastLoadedAgent,
} from '@/lib/complaints';
import { formatDateTime } from '@/lib/date';
import { fullName, truncate } from '@/lib/format';
import {
  PRIORITY_LABELS,
  PRIORITY_ORDER,
  historyActionLabel,
  priorityBadgeTone,
  priorityLabel,
  statusBadgeTone,
  statusLabel,
} from '@/lib/labels';
import { canManageComplaints, isAdminRole } from '@/lib/roles';
import { z } from '@/lib/zod';
import { useAuthStore } from '@/stores/auth.store';
import type { ComplaintStatus, Priority } from '@/types';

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
  const [priorityError, setPriorityError] = useState('');
  const [assignError, setAssignError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [templateId, setTemplateId] = useState('');

  const detailQuery = useQuery({
    queryKey: ['complaints', 'detail', id],
    queryFn: () => getComplaint(id as string),
    refetchInterval: 60_000,
    enabled: Boolean(id),
  });

  const historyQuery = useQuery({
    queryKey: ['complaint', id, 'history'],
    queryFn: () => getComplaintHistory(id as string),
    refetchInterval: 60_000,
    enabled: Boolean(id),
  });

  const messagesQuery = useQuery({
    queryKey: ['complaint', id, 'messages'],
    queryFn: () => getComplaintMessages(id as string),
    refetchInterval: 60_000,
    enabled: Boolean(id),
  });

  const templatesQuery = useQuery({
    queryKey: ['response-templates', 'active'],
    queryFn: () => listResponseTemplates(false),
    enabled: Boolean(id) && (role === 'ADMIN' || role === 'SE'),
  });

  const workloadQuery = useQuery({
    queryKey: ['users', 'se-workload'],
    queryFn: getSeWorkload,
    enabled: Boolean(id) && canManageComplaints(role),
  });

  const invalidateDetail = () => {
    void queryClient.invalidateQueries({ queryKey: ['complaints'] });
    void queryClient.invalidateQueries({ queryKey: ['complaint', id] });
  };

  const statusMutation = useMutation({
    mutationFn: (next: ComplaintStatus) =>
      updateComplaintStatus(complaintId, next, { silentError: true }),
    onSuccess: () => {
      toast.success('Estado actualizado');
      invalidateDetail();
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
      invalidateDetail();
      setUnassignOpen(false);
    },
  });

  const priorityMutation = useMutation({
    mutationFn: (next: Priority) =>
      editComplaint(complaintId, { priority: next }, { silentError: true }),
    onSuccess: () => {
      toast.success('Prioridad actualizada');
      setPriorityError('');
      invalidateDetail();
    },
    onError: (err) => setPriorityError(getErrorMessage(err)),
  });

  const assignLeastMutation = useMutation({
    mutationFn: (assignedToId: string) =>
      assignComplaint(complaintId, assignedToId, { silentError: true }),
    onSuccess: () => {
      toast.success('Queja asignada');
      setAssignError('');
      invalidateDetail();
    },
    onError: (err) => setAssignError(getErrorMessage(err)),
  });

  const responseMutation = useMutation({
    mutationFn: (text: string) =>
      addComplaintResponse(complaintId, text, { silentError: true }),
    onSuccess: () => {
      toast.success('Respuesta enviada');
      setResponseText('');
      setTemplateId('');
      setResponseError('');
      setResponseFormError('');
      invalidateDetail();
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
  const isAdmin = isAdminRole(role);
  const currentPriority: Priority = complaint.priority ?? 'MEDIA';
  const overdue = isOverdue(complaint.dueAt, complaint.status);
  const slaText = formatSla(complaint.dueAt);
  const isFinalized = complaint.status === 'REALIZADO';
  const leastLoaded = pickLeastLoadedAgent(workloadQuery.data ?? []);
  const leastLoadedOpen = leastLoaded
    ? leastLoaded.counts.PENDIENTE + leastLoaded.counts.EN_PROCESO
    : 0;
  const alreadyLeastLoaded = Boolean(
    leastLoaded && complaint.assignedTo?.id === leastLoaded.id,
  );
  const templates = templatesQuery.data ?? [];
  const selectedTemplate = templates.find((item) => item.id === templateId);

  const handleInsertTemplate = () => {
    if (!selectedTemplate) return;
    const current = responseText.trimEnd();
    const next = current
      ? `${current}\n\n${selectedTemplate.body}`
      : selectedTemplate.body;
    if (next.length > 2000) {
      setResponseFormError('La respuesta no puede superar 2000 caracteres');
      return;
    }
    setResponseText(next);
    setResponseError('');
    setResponseFormError('');
  };

  return (
    <div>
      {backLink}
      <PageHeader
        title="Detalle de la queja"
        actions={
          isAdmin ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditOpen(true)}
                leftIcon={<Pencil size={15} aria-hidden="true" />}
              >
                Editar queja
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDuplicateOpen(true)}
                disabled={Boolean(complaint.duplicateOfId)}
                title={
                  complaint.duplicateOfId
                    ? 'La queja ya fue marcada como duplicada'
                    : undefined
                }
                leftIcon={<Copy size={15} aria-hidden="true" />}
              >
                Marcar como duplicada
              </Button>
            </>
          ) : undefined
        }
      />

      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusBadgeTone(complaint.status)}>
            {statusLabel(complaint.status)}
          </Badge>
          <Badge tone={priorityBadgeTone(currentPriority)}>
            {priorityLabel(currentPriority)}
          </Badge>
          <Badge
            tone={
              overdue ? 'danger' : complaint.dueAt ? 'info' : 'neutral'
            }
          >
            {slaText}
          </Badge>
          <Badge tone="neutral">{complaint.type.name}</Badge>
          <UpdatedAgo
            timestamp={detailQuery.dataUpdatedAt}
            className="sm:ml-auto"
          />
        </div>

        {complaint.duplicateOf && (
          <p className="mt-3 text-sm">
            <Link
              to={`/complaints/${complaint.duplicateOf.id}`}
              className="inline-flex min-h-11 items-center rounded-md font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Duplicada de:{' '}
              {truncate(complaint.duplicateOf.description, 100)}
            </Link>
          </p>
        )}

        {canManage && (
          <div className="mt-4 border-t border-border pt-4">
            <div className="flex flex-col gap-1.5 sm:max-w-xs">
              <label
                htmlFor="complaint-priority"
                className="text-label-caps uppercase text-muted-foreground"
              >
                Prioridad
              </label>
              <Select
                id="complaint-priority"
                aria-label="Prioridad"
                value={currentPriority}
                disabled={priorityMutation.isPending}
                onChange={(event) => {
                  const next = event.target.value as Priority;
                  if (next === currentPriority) return;
                  setPriorityError('');
                  priorityMutation.mutate(next);
                }}
              >
                {PRIORITY_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {PRIORITY_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>
            {priorityError && (
              <p
                role="alert"
                className="mt-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-sm font-medium text-destructive-strong"
              >
                {priorityError}
              </p>
            )}
          </div>
        )}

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
          {complaint.resolvedAt && (
            <p>
              <span className="font-semibold text-foreground">Resuelta:</span>{' '}
              <span className="text-muted-foreground">
                {formatDateTime(complaint.resolvedAt)}
              </span>
            </p>
          )}
          {(complaint.reopenedCount ?? 0) > 0 && (
            <p>
              <span className="font-semibold text-foreground">Reaperturas:</span>{' '}
              <span className="text-muted-foreground">
                {complaint.reopenedCount}
              </span>
            </p>
          )}
        </div>
      </Card>

      {complaint.rating != null && (
        <Card className="mt-4 p-4 sm:p-6">
          <h2 className="font-display text-headline-sm text-foreground">
            Calificación
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span
              role="img"
              aria-label={`Calificación: ${complaint.rating} de 5 estrellas`}
              className="inline-flex items-center gap-0.5"
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  size={18}
                  aria-hidden="true"
                  className={
                    star <= complaint.rating!
                      ? 'fill-accent text-accent'
                      : 'text-muted-foreground'
                  }
                />
              ))}
            </span>
            <span className="text-sm font-semibold tabular-nums text-foreground">
              {complaint.rating} / 5
            </span>
            {complaint.ratedAt && (
              <span className="text-xs text-muted-foreground">
                {formatDateTime(complaint.ratedAt)}
              </span>
            )}
          </div>
          {complaint.ratingComment && (
            <p className="mt-3 whitespace-pre-wrap break-words rounded-md border border-border bg-surface-container-low p-3.5 text-sm leading-relaxed text-foreground">
              {complaint.ratingComment}
            </p>
          )}
        </Card>
      )}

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

          <div className="mt-4 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (!leastLoaded || assignLeastMutation.isPending) return;
                  setAssignError('');
                  assignLeastMutation.mutate(leastLoaded.id);
                }}
                isLoading={assignLeastMutation.isPending}
                disabled={
                  !leastLoaded ||
                  workloadQuery.isLoading ||
                  workloadQuery.isError ||
                  isFinalized ||
                  alreadyLeastLoaded
                }
                leftIcon={<UserCheck size={15} aria-hidden="true" />}
              >
                Asignar al de menor carga
              </Button>
              {leastLoaded && (
                <span className="text-xs text-muted-foreground">
                  {fullName(leastLoaded)} · {leastLoadedOpen} abierta(s)
                </span>
              )}
            </div>
            {workloadQuery.isLoading && (
              <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
                Calculando carga…
              </p>
            )}
            {workloadQuery.isError && (
              <div
                role="alert"
                className="mt-2 flex flex-wrap items-center gap-2 text-sm text-destructive"
              >
                <span>No se pudo calcular la carga de los agentes.</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void workloadQuery.refetch()}
                >
                  Reintentar
                </Button>
              </div>
            )}
            {!workloadQuery.isLoading &&
              !workloadQuery.isError &&
              !leastLoaded && (
                <p className="mt-2 text-xs text-muted-foreground">
                  No hay agentes SE activos.
                </p>
              )}
            {alreadyLeastLoaded && (
              <p className="mt-2 text-xs text-muted-foreground">
                Ya está asignada al agente de menor carga.
              </p>
            )}
            {isFinalized && (
              <p className="mt-2 text-xs text-muted-foreground">
                La queja está finalizada; no se puede reasignar.
              </p>
            )}
            {assignError && (
              <p
                role="alert"
                className="mt-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-sm font-medium text-destructive-strong"
              >
                {assignError}
              </p>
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
            <div className="mb-4">
              <label
                htmlFor="response-template"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Plantilla
              </label>
              {templatesQuery.isLoading ? (
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  Cargando plantillas…
                </p>
              ) : templatesQuery.isError ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center gap-2 text-sm text-destructive"
                >
                  <span>No se pudieron cargar las plantillas.</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void templatesQuery.refetch()}
                  >
                    Reintentar
                  </Button>
                </div>
              ) : templates.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No hay plantillas de respuesta activas.
                </p>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Select
                    id="response-template"
                    aria-label="Plantilla de respuesta"
                    value={templateId}
                    onChange={(event) => {
                      setTemplateId(event.target.value);
                      setResponseFormError('');
                    }}
                    className="sm:flex-1"
                  >
                    <option value="">Selecciona una plantilla</option>
                    {templates.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.title}
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleInsertTemplate}
                    disabled={!selectedTemplate}
                  >
                    Insertar
                  </Button>
                </div>
              )}
            </div>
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

      <Card className="mt-4 p-4 sm:p-6">
        <h2 className="font-display text-headline-sm text-foreground">
          Mensajes del ciudadano
        </h2>

        {messagesQuery.isLoading ? (
          <div className="mt-3 space-y-2" aria-label="Cargando mensajes" aria-busy="true">
            <div className="skeleton h-4 w-3/4 rounded" aria-hidden="true" />
            <div className="skeleton h-4 w-1/2 rounded" aria-hidden="true" />
            <span className="sr-only">Cargando mensajes…</span>
          </div>
        ) : messagesQuery.isError ? (
          <div className="mt-3">
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(messagesQuery.error) ||
                'No se pudieron cargar los mensajes'}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={() => void messagesQuery.refetch()}
            >
              Reintentar
            </Button>
          </div>
        ) : (messagesQuery.data ?? []).length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Sin mensajes del ciudadano.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {(messagesQuery.data ?? []).map((message) => (
              <li
                key={message.id}
                className="rounded-md border border-border bg-surface-container-low p-3.5"
              >
                <p className="text-sm font-semibold text-foreground">
                  {fullName(message.author)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDateTime(message.createdAt)}
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                  {message.body}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-4 p-4 sm:p-6">
        <h2 className="font-display text-headline-sm text-foreground">
          Historial
        </h2>

        {historyQuery.isLoading ? (
          <div className="mt-3 space-y-2" aria-label="Cargando historial" aria-busy="true">
            <div className="skeleton h-4 w-2/3 rounded" aria-hidden="true" />
            <div className="skeleton h-4 w-1/2 rounded" aria-hidden="true" />
            <span className="sr-only">Cargando historial…</span>
          </div>
        ) : historyQuery.isError ? (
          <div className="mt-3">
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(historyQuery.error) ||
                'No se pudo cargar el historial'}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={() => void historyQuery.refetch()}
            >
              Reintentar
            </Button>
          </div>
        ) : (historyQuery.data ?? []).length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Aún no hay historial para esta queja.
          </p>
        ) : (
          <ol className="mt-3 space-y-4 border-l border-border pl-4">
            {(historyQuery.data ?? []).map((entry) => {
              const description = auditDescription(
                entry.action,
                entry.details,
              );
              return (
                <li key={entry.id} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[1.3125rem] top-1.5 size-2 rounded-full bg-primary"
                  />
                  <p className="text-sm font-semibold text-foreground">
                    {historyActionLabel(entry.action)}
                  </p>
                  {description && (
                    <p className="mt-0.5 whitespace-normal break-words text-xs text-muted-foreground">
                      {description}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {entry.actor ? fullName(entry.actor) : 'Sistema'} ·{' '}
                    {formatDateTime(entry.createdAt)}
                  </p>
                </li>
              );
            })}
          </ol>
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

      {isAdmin && (
        <>
          <EditComplaintModal
            open={editOpen}
            complaint={complaint}
            onClose={() => setEditOpen(false)}
            onSaved={() => setEditOpen(false)}
          />
          <DuplicateComplaintModal
            open={duplicateOpen}
            complaintId={complaint.id}
            onClose={() => setDuplicateOpen(false)}
            onDuplicated={() => setDuplicateOpen(false)}
          />
        </>
      )}
    </div>
  );
}
