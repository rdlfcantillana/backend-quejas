import { Check, Clock, Play, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/cn';
import { transitionLabel } from '@/lib/complaints';
import { formatDate, formatDateTime } from '@/lib/date';
import { STATUS_ORDER, statusBadgeTone, statusLabel } from '@/lib/labels';
import type { ComplaintStatus } from '@/types';

interface StatusPipelineProps {
  status: ComplaintStatus;
  createdAt: string;
  startedAt: string | null;
  resolvedAt: string | null;
  dueAt: string | null;
  slaText: string;
  overdue: boolean;
  transitions: ComplaintStatus[];
  isAdmin: boolean;
  selectValue: string;
  pending: boolean;
  pendingNext: ComplaintStatus | null;
  error: string;
  onTransition: (next: ComplaintStatus) => void;
  onSelectTransition: (value: string) => void;
}

const CURRENT_MARKER: Record<ComplaintStatus, string> = {
  PENDIENTE: 'border-warning bg-warning-soft text-warning-foreground',
  EN_PROCESO: 'border-info bg-info-soft text-info-foreground',
  REALIZADO: 'border-success bg-success-soft text-success-foreground',
};

const CURRENT_TEXT: Record<ComplaintStatus, string> = {
  PENDIENTE: 'text-warning-foreground',
  EN_PROCESO: 'text-info-foreground',
  REALIZADO: 'text-success-foreground',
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

function emptyNote(status: ComplaintStatus): string {
  if (status === 'REALIZADO') {
    return 'La queja está realizada. Si la ciudadanía la reabre, volverá a En proceso.';
  }
  return 'Solo el agente asignado o un administrador puede cambiar el estado.';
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
  isAdmin,
  selectValue,
  pending,
  pendingNext,
  error,
  onTransition,
  onSelectTransition,
}: StatusPipelineProps) {
  const currentIndex = STATUS_ORDER.indexOf(status);
  const linearNext = nextLinearTransition(status, transitions);
  const hasActions = transitions.length > 0;

  const stepDate: Record<ComplaintStatus, string> = {
    PENDIENTE: createdAt ? `Creada ${formatDate(createdAt)}` : '—',
    EN_PROCESO: startedAt ? `Inicio ${formatDate(startedAt)}` : '—',
    REALIZADO: resolvedAt ? `Resuelta ${formatDate(resolvedAt)}` : '—',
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
        {STATUS_ORDER.map((step, index) => {
          const isDone = index < currentIndex;
          const isCurrent = index === currentIndex;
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
                        : 'border-outline-variant bg-card text-muted-foreground',
                  )}
                >
                  {isDone ? (
                    <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                {index < STATUS_ORDER.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-0.5 flex-1 rounded-full',
                      index < currentIndex ? 'bg-success' : 'bg-border',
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

      {isAdmin && hasActions && (
        <div className={cn('w-full sm:max-w-xs', linearNext ? 'mt-3' : 'mt-4')}>
          <label
            htmlFor="complaint-status-select"
            className="mb-1.5 block text-label-caps uppercase text-muted-foreground"
          >
            Cambiar estado
          </label>
          <Select
            id="complaint-status-select"
            aria-label="Cambiar estado a…"
            value={selectValue}
            disabled={pending}
            onChange={(event) => onSelectTransition(event.target.value)}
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
      )}

      {!hasActions && (
        <p className="mt-4 text-xs text-muted-foreground">
          {emptyNote(status)}
        </p>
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
