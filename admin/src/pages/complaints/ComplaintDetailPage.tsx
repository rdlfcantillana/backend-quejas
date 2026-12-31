import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  Copy,
  ExternalLink,
  MapPin,
  MessageSquare,
  Pencil,
  Send,
  Star,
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
import { AssignmentPanel } from '@/components/complaints/AssignmentPanel';
import { CancelComplaintModal } from '@/components/complaints/CancelComplaintModal';
import { DuplicateComplaintModal } from '@/components/complaints/DuplicateComplaintModal';
import { EditComplaintModal } from '@/components/complaints/EditComplaintModal';
import { StatusPipeline } from '@/components/complaints/StatusPipeline';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Skeleton } from '@/components/shared/Skeleton';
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
  assignedAtFromHistory,
  canCancelComplaint,
  canRespond,
  canUnassign,
  formatSla,
  isOverdue,
  openWorkload,
  pickLeastLoadedAgent,
  statusEnteredAt,
} from '@/lib/complaints';
import { formatDateTime } from '@/lib/date';
import { fullName, initials, truncate } from '@/lib/format';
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

function DetailSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="space-y-4">
      <span className="sr-only">Cargando queja…</span>
      <div className="rounded-lg border border-border bg-card p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-5 w-24 rounded-sm" />
          <Skeleton className="h-5 w-14 rounded-sm" />
          <Skeleton className="h-5 w-28 rounded-sm" />
        </div>
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3 border-t border-border pt-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="space-y-1.5">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="h-3.5 w-28 max-w-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-3 w-2/3" />
        </div>
        <div className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-8 w-32" />
        </div>
      </div>
      <div className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
      </div>
    </div>
  );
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
  const [statusError, setStatusError] = useState('');
  const [responseText, setResponseText] = useState('');
  const [responseError, setResponseError] = useState('');
  const [responseFormError, setResponseFormError] = useState('');
  const [priorityError, setPriorityError] = useState('');
  const [assignError, setAssignError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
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
    enabled: Boolean(id) && isSeUser,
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
      setStatusError('');
    },
    onError: (err) => {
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
        <DetailSkeleton />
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
        <DetailSkeleton />
      </div>
    );
  }

  const isAssignedSe = Boolean(
    role === 'SE' && complaint.assignedTo?.id === user?.id,
  );
  const transitions = allowedStatusTransitions(
    complaint.status,
    role,
    isAssignedSe,
  );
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
  const isAnnulled = complaint.status === 'ANULADA';
  const canCancel = canCancelComplaint(complaint.status, role);
  const showAdminActions = isAdmin && !isAnnulled;
  const overdue = isOverdue(complaint.dueAt, complaint.status);
  const slaText = isAnnulled ? 'No aplica' : formatSla(complaint.dueAt);
  const isFinalized = complaint.status === 'REALIZADO';
  const leastLoaded = pickLeastLoadedAgent(workloadQuery.data ?? []);
  const leastLoadedOpen = leastLoaded ? openWorkload(leastLoaded.counts) : 0;
  const alreadyLeastLoaded = Boolean(
    leastLoaded && complaint.assignedTo?.id === leastLoaded.id,
  );
  const templates = templatesQuery.data ?? [];
  const selectedTemplate = templates.find((item) => item.id === templateId);

  const history = historyQuery.data ?? [];
  const startedAt = statusEnteredAt(history, 'EN_PROCESO');
  const realizedAt =
    complaint.resolvedAt ?? statusEnteredAt(history, 'REALIZADO');
  const assignedAt = assignedAtFromHistory(
    history,
    complaint.assignedTo?.id,
  );
  const assignedWorkload = complaint.assignedTo
    ? (workloadQuery.data ?? []).find(
        (agent) => agent.id === complaint.assignedTo?.id,
      )
    : undefined;
  const assignedOpenCount = assignedWorkload
    ? openWorkload(assignedWorkload.counts)
    : null;

  const handleTransition = (next: ComplaintStatus) => {
    if (statusMutation.isPending) return;
    setStatusError('');
    statusMutation.mutate(next);
  };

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
          showAdminActions || canCancel ? (
            <>
              {showAdminActions && (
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
              )}
              {canCancel && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCancelOpen(true)}
                  leftIcon={<Ban size={15} aria-hidden="true" />}
                  className="border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive-soft hover:text-destructive-strong"
                >
                  Anular queja
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusBadgeTone(complaint.status)}>
            {statusLabel(complaint.status)}
          </Badge>
          <Badge tone={priorityBadgeTone(currentPriority)}>
            {priorityLabel(currentPriority)}
          </Badge>
          <Badge
            tone={
              overdue
                ? 'danger'
                : complaint.dueAt && !isAnnulled
                  ? 'info'
                  : 'neutral'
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

        <div className="mt-4 flex flex-col gap-4 border-t border-border pt-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
          <dl className="flex flex-1 flex-wrap content-start gap-x-8 gap-y-3 text-sm">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-muted-foreground">
                Ciudadano
              </dt>
              <dd className="break-words font-medium text-foreground">
                {fullName(complaint.createdBy)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-muted-foreground">
                Creada
              </dt>
              <dd className="whitespace-nowrap font-mono text-[0.8125rem] tabular-nums text-foreground">
                {formatDateTime(complaint.createdAt)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-muted-foreground">
                Actualizada
              </dt>
              <dd className="whitespace-nowrap font-mono text-[0.8125rem] tabular-nums text-foreground">
                {formatDateTime(complaint.updatedAt)}
              </dd>
            </div>
            {complaint.resolvedAt && (
              <div className="min-w-0">
                <dt className="text-xs font-medium text-muted-foreground">
                  Resuelta
                </dt>
                <dd className="whitespace-nowrap font-mono text-[0.8125rem] tabular-nums text-foreground">
                  {formatDateTime(complaint.resolvedAt)}
                </dd>
              </div>
            )}
            {complaint.cancelledAt && (
              <div className="min-w-0">
                <dt className="text-xs font-medium text-muted-foreground">
                  Anulada
                </dt>
                <dd className="whitespace-nowrap font-mono text-[0.8125rem] tabular-nums text-foreground">
                  {formatDateTime(complaint.cancelledAt)}
                </dd>
              </div>
            )}
            {(complaint.reopenedCount ?? 0) > 0 && (
              <div className="min-w-0">
                <dt className="text-xs font-medium text-muted-foreground">
                  Reaperturas
                </dt>
                <dd className="font-mono text-[0.8125rem] tabular-nums text-foreground">
                  {complaint.reopenedCount}
                </dd>
              </div>
            )}
          </dl>

          {canManage && (
            <div className="w-full shrink-0 lg:w-56">
              <label
                htmlFor="complaint-priority"
                className="mb-1.5 block text-xs font-medium text-muted-foreground"
              >
                Prioridad
              </label>
              <Select
                id="complaint-priority"
                aria-label="Prioridad"
                value={currentPriority}
                disabled={priorityMutation.isPending || isAnnulled}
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
        </div>
      </Card>

      <Card className="mt-4 overflow-hidden p-0">
        <div className="grid md:grid-cols-2">
          <StatusPipeline
            status={complaint.status}
            createdAt={complaint.createdAt}
            startedAt={startedAt}
            resolvedAt={realizedAt}
            dueAt={complaint.dueAt}
            slaText={slaText}
            overdue={overdue}
            transitions={transitions}
            role={role}
            isAssigned={Boolean(complaint.assignedTo)}
            pending={statusMutation.isPending}
            pendingNext={
              statusMutation.isPending
                ? (statusMutation.variables ?? null)
                : null
            }
            error={statusError}
            onTransition={handleTransition}
            cancelReason={complaint.cancelReason}
            cancelNote={complaint.cancelNote}
            cancelledAt={complaint.cancelledAt}
          />
          <AssignmentPanel
            assignedTo={complaint.assignedTo}
            assignedAt={assignedAt}
            assignedOpenCount={assignedOpenCount}
            workloadLoading={workloadQuery.isLoading}
            workloadError={workloadQuery.isError}
            leastLoaded={leastLoaded}
            leastLoadedOpen={leastLoadedOpen}
            alreadyLeastLoaded={alreadyLeastLoaded}
            isFinalized={isFinalized}
            isAnnulled={isAnnulled}
            canUnassignNow={canUnassign(complaint.status)}
            canManage={canManage}
            leastPending={assignLeastMutation.isPending}
            assignError={assignError}
            onAssignClick={() => setAssignOpen(true)}
            onUnassignClick={() => setUnassignOpen(true)}
            onAssignLeast={() => {
              if (!leastLoaded || assignLeastMutation.isPending) return;
              setAssignError('');
              assignLeastMutation.mutate(leastLoaded.id);
            }}
            onRetryWorkload={() => void workloadQuery.refetch()}
          />
        </div>
      </Card>

      <Card className="mt-4 p-4 sm:p-5">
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
              <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-foreground">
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

      <Card className="mt-4 p-4 sm:p-5">
        <h2 className="font-display text-headline-sm text-foreground">
          Respuestas
        </h2>

        {complaint.responses.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={MessageSquare}
            title="Sin respuestas todavía"
            description={'Aún no hay respuestas para esta queja.'}
            className="mt-3"
          />
        ) : (
          <ul className="mt-3 space-y-2.5">
            {complaint.responses.map((response, index) => (
              <li
                key={response.id ?? `${response.createdAt}-${index}`}
                className="flex gap-3 rounded-md border border-primary/20 bg-primary-soft/35 p-3.5"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-[0.6875rem] font-bold text-primary-foreground"
                >
                  {initials(fullName(response.createdBy))}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <p className="text-sm font-semibold text-foreground">
                      {fullName(response.createdBy)}
                    </p>
                    <p className="font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                      {formatDateTime(response.createdAt)}
                    </p>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                    {response.response}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}

        {isAnnulled ? (
          <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
            La queja está anulada.
          </p>
        ) : (
          !canSendResponse &&
          !isFinalized &&
          (role === 'ADMIN' || role === 'SUPPORT') && (
            <p className="mt-5 rounded-md border border-border bg-surface-container-low px-3.5 py-2.5 text-xs text-muted-foreground">
              Solo el agente SE asignado puede responder esta queja.
            </p>
          )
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

      <Card className="mt-4 p-4 sm:p-5">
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
          <EmptyState
            variant="inline"
            icon={MessageSquare}
            title="Sin mensajes por ahora"
            description="Sin mensajes del ciudadano."
            className="mt-3"
          />
        ) : (
          <ul className="mt-3 space-y-2.5">
            {(messagesQuery.data ?? []).map((message) => (
              <li
                key={message.id}
                className="flex gap-3 rounded-md border border-border bg-surface-container-low p-3.5"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-[0.6875rem] font-bold text-muted-foreground"
                >
                  {initials(fullName(message.author))}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <p className="text-sm font-semibold text-foreground">
                      {fullName(message.author)}
                    </p>
                    <p className="font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                      {formatDateTime(message.createdAt)}
                    </p>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                    {message.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {complaint.rating != null && (
        <Card className="mt-4 p-4 sm:p-5">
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
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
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

      <Card className="mt-4 p-4 sm:p-5">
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
          <EmptyState
            variant="inline"
            title="Sin historial"
            description="Aún no hay historial para esta queja."
            className="mt-3"
          />
        ) : (
          <ol className="mt-4 space-y-3.5 border-l border-border pl-4">
            {(historyQuery.data ?? []).map((entry) => {
              const label = historyActionLabel(entry.action);
              const description = auditDescription(
                entry.action,
                entry.details,
              );
              const distinct = Boolean(description) && description !== label;
              return (
                <li key={entry.id} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[1.3125rem] top-1.5 size-2 rounded-full bg-primary ring-4 ring-card"
                  />
                  <p className="text-sm font-semibold text-foreground">{label}</p>
                  {distinct && (
                    <p className="mt-0.5 whitespace-normal break-words text-xs text-muted-foreground">
                      {description}
                    </p>
                  )}
                  <p className="mt-0.5 font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                    {entry.actor ? fullName(entry.actor) : 'Sistema'} ·{' '}
                    {formatDateTime(entry.createdAt)}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      {canManage && !isAnnulled && (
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

      {isAdmin && !isAnnulled && (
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

      {canManage && !isAnnulled && (
        <CancelComplaintModal
          open={cancelOpen}
          complaint={complaint}
          onClose={() => setCancelOpen(false)}
          onCancelled={() => setCancelOpen(false)}
        />
      )}
    </div>
  );
}
