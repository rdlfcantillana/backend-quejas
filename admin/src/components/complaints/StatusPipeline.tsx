import { Ban, Check, Clock, Play, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { transitionLabel } from '@/lib/complaints';
import { formatDate, formatDateTime } from '@/lib/date';
import {
  cancelReasonLabel,
  statusBadgeTone,
  statusLabel,
} from '@/lib/labels';
import type { CancelReason, ComplaintStatus, Role } from '@/types';

interface StatusPipelineProps {
  status: ComplaintStatus;
  createdAt: string;
  startedAt: string | null;
  resolvedAt: string | null;
  dueAt: string | null;
  slaText: string;
  overdue: boolean;
  transitions: ComplaintStatus[];
  role: Role | null | undefined;
  isAssigned: boolean;
  pending: boolean;
  pendingNext: ComplaintStatus | null;
  error: string;
  onTransition: (next: ComplaintStatus) => void;
  cancelReason?: CancelReason | null;
  cancelNote?: string | null;
  cancelledAt?: string | null;
}

const PIPELINE_STEPS: ComplaintStatus[] = [
  'PENDIENTE',
  'EN_PROCESO',
  'REALIZADO',
];

const CURRENT_MARKER: Record<ComplaintStatus, string> = {
  PENDIENTE: 'border-warning bg-warning-soft text-warning-foreground',
  EN_PROCESO: 'border-info bg-info-soft text-info-foreground',
  REALIZADO: 'border-success bg-success-soft text-success-foreground',
  ANULADA: 'border-outline-variant bg-muted text-muted-foreground',
};

const CURRENT_TEXT: Record<ComplaintStatus, string> = {
  PENDIENTE: 'text-warning-foreground',
  EN_PROCESO: 'text-info-foreground',
  REALIZADO: 'text-success-foreground',
  ANULADA: 'text-muted-foreground',
};

function nextLinearTransition(
  status: ComplaintStatus,
  transitions: ComplaintStatus[],
): ComplaintStatus | null {
  if (status === 'PENDIENTE' && transitions.includes('EN_PROCESO')) {
    return 'EN_PROCESO';
  }
  if (status === 'EN_PROCESO' && transitions.includes('REALIZADO')) {
    return 'REALIZADO';
  }
  return null;
}

function emptyNote(
  status: ComplaintStatus,
  role: Role | null | undefined,
  isAssigned: boolean,
): string {
  if (status === 'ANULADA') {
    return 'La queja está anulada.';
  }
  if (status === 'REALIZADO') {
    return 'La queja ya está finalizada.';
  }
  if ((role === 'ADMIN' || role === 'SUPPORT') && !isAssigned) {
    return 'Asigna primero la queja a un agente SE para que pueda atenderla.';
  }
  return 'Solo el agente SE asignado puede cambiar el estado de esta queja.';
}

export function StatusPipeline({
  status,
  createdAt,
  startedAt,
  resolvedAt,
  dueAt,
  slaText,
  overdue,
  transitions,
  role,
  isAssigned,
  pending,
  pendingNext,
  error,
  onTransition,
  cancelReason,
  cancelNote,
  cancelledAt,
}: StatusPipelineProps) {
  const isAnnulled = status === 'ANULADA';
  const currentIndex = PIPELINE_STEPS.indexOf(status);
  const linearNext = nextLinearTransition(status, transitions);
  const hasActions = transitions.length > 0;

  const stepDate: Record<ComplaintStatus, string> = {
    PENDIENTE: createdAt ? `Creada ${formatDate(createdAt)}` : '—',
    EN_PROCESO: startedAt ? `Inicio ${formatDate(startedAt)}` : '—',
    REALIZADO: resolvedAt ? `Resuelta ${formatDate(resolvedAt)}` : '—',
    ANULADA: cancelledAt ? `Anulada ${formatDate(cancelledAt)}` : '—',
  };

  return (
    <section
      aria-labelledby="complaint-status-heading"
      className="min-w-0 p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-label-caps uppercase text-muted-foreground">
            Flujo de atención
          </p>
          <h2
            id="complaint-status-heading"
            className="font-display text-headline-sm text-foreground"
          >
            Estado
          </h2>
        </div>
        <Badge tone={statusBadgeTone(status)}>{statusLabel(status)}</Badge>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        Estado actual: {statusLabel(status)}
      </p>

      <ol
        className="mt-4 grid grid-cols-3 gap-2"
        aria-label="Progreso de la queja"
      >
        {PIPELINE_STEPS.map((step, index) => {
          const isDone = !isAnnulled && index < currentIndex;
          const isCurrent = !isAnnulled && index === currentIndex;
          return (
            <li
              key={step}
              aria-current={isCurrent ? 'step' : undefined}
              className="min-w-0"
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-label-md tabular-nums',
                    isCurrent
                      ? cn(CURRENT_MARKER[step], 'ring-4 ring-ring-halo')
                      : isDone
                        ? 'border-success/60 bg-success-soft text-success-foreground'
                        : isAnnulled
                          ? 'border-outline-variant bg-muted text-muted-foreground'
                          : 'border-outline-variant bg-card text-muted-foreground',
                  )}
                >
                  {isDone ? (
                    <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                {index < PIPELINE_STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-0.5 flex-1 rounded-full',
                      isDone ? 'bg-success' : 'bg-border',
                    )}
                  />
                )}
              </div>
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span
                  className={cn(
                    'text-sm font-semibold',
                    isDone || isCurrent
                      ? 'text-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  {statusLabel(step)}
                </span>
                {isCurrent && (
                  <span
                    className={cn(
                      'text-label-caps uppercase',
                      CURRENT_TEXT[step],
                    )}
                  >
                    Actual
                  </span>
                )}
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                {stepDate[step]}
              </p>
            </li>
          );
        })}
      </ol>

      {isAnnulled ? (
        <div className="mt-4 rounded-md border border-border bg-muted/40 p-3.5">
          <div className="flex items-start gap-2">
            <Ban
              size={16}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-muted-foreground"
            />
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Queja anulada
              </p>
              <p className="text-sm text-muted-foreground">
                Motivo:{' '}
                <span className="font-medium text-foreground">
                  {cancelReasonLabel(cancelReason)}
                </span>
              </p>
              {cancelNote && cancelNote.trim() !== '' && (
                <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                  Nota: {cancelNote}
                </p>
              )}
              {cancelledAt && (
                <p className="text-xs tabular-nums text-muted-foreground">
                  Anulada el {formatDateTime(cancelledAt)}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div
            className={cn(
              'mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-3 py-2.5',
              overdue
                ? 'border-destructive/30 bg-destructive-soft text-destructive-strong'
                : 'border-border bg-surface-container-low text-foreground',
            )}
          >
            {overdue ? (
              <TriangleAlert size={15} aria-hidden="true" className="shrink-0" />
            ) : (
              <Clock
                size={15}
                aria-hidden="true"
                className="shrink-0 text-muted-foreground"
              />
            )}
            <span className="text-sm font-semibold">{slaText}</span>
            {dueAt && (
              <span
                className={cn(
                  'text-xs',
                  overdue ? 'text-destructive-strong' : 'text-muted-foreground',
                )}
              >
                Límite: {formatDateTime(dueAt)}
              </span>
            )}
          </div>

          {linearNext && (
            <div className="mt-4">
              <Button
                onClick={() => onTransition(linearNext)}
                isLoading={pending && pendingNext === linearNext}
                disabled={pending}
                className="w-full sm:w-auto"
                leftIcon={
                  linearNext === 'REALIZADO' ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <Play size={16} aria-hidden="true" />
                  )
                }
              >
                {transitionLabel(linearNext)}
              </Button>
            </div>
          )}

          {!hasActions && (
            <p className="mt-4 text-xs text-muted-foreground">
              {emptyNote(status, role, isAssigned)}
            </p>
          )}
        </>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-sm font-medium text-destructive-strong"
        >
          {error}
        </div>
      )}
    </section>
  );
}
