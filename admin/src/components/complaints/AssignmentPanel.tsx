import { UserCheck, UserMinus, UserPlus, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatOpenWorkload } from '@/lib/complaints';
import { formatDateTime, formatElapsedSince } from '@/lib/date';
import { fullName, initials } from '@/lib/format';

export interface AssignmentAgent {
  id: string;
  name: string;
  lastname: string;
}

interface AssignmentPanelProps {
  assignedTo: AssignmentAgent | null;
  assignedAt: string | null;
  assignedOpenCount: number | null;
  workloadLoading: boolean;
  workloadError: boolean;
  leastLoaded: AssignmentAgent | null;
  leastLoadedOpen: number;
  alreadyLeastLoaded: boolean;
  isFinalized: boolean;
  isAnnulled?: boolean;
  canUnassignNow: boolean;
  canManage: boolean;
  leastPending: boolean;
  assignError: string;
  onAssignClick: () => void;
  onUnassignClick: () => void;
  onAssignLeast: () => void;
  onRetryWorkload: () => void;
}

export function AssignmentPanel({
  assignedTo,
  assignedAt,
  assignedOpenCount,
  workloadLoading,
  workloadError,
  leastLoaded,
  leastLoadedOpen,
  alreadyLeastLoaded,
  isFinalized,
  isAnnulled = false,
  canUnassignNow,
  canManage,
  leastPending,
  assignError,
  onAssignClick,
  onUnassignClick,
  onAssignLeast,
  onRetryWorkload,
}: AssignmentPanelProps) {
  return (
    <section
      aria-labelledby="complaint-assignment-heading"
      className="min-w-0 border-t border-border p-4 sm:p-6 md:border-l md:border-t-0"
    >
      <div>
        <p className="text-label-caps uppercase text-muted-foreground">
          Responsable
        </p>
        <h2
          id="complaint-assignment-heading"
          className="font-display text-headline-sm text-foreground"
        >
          Asignación
        </h2>
      </div>

      <div
        aria-live="polite"
        className="mt-4 flex items-start gap-3 rounded-md border border-border bg-surface-container-low p-3"
      >
        {assignedTo ? (
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary-soft-foreground"
          >
            {initials(fullName(assignedTo))}
          </span>
        ) : (
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-dashed border-outline-variant bg-card text-muted-foreground"
          >
            <UserRound size={18} aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {assignedTo ? (
            <>
              <p className="break-words text-sm font-semibold text-foreground">
                {fullName(assignedTo)}
              </p>
              {(assignedOpenCount != null || assignedAt) && (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  {assignedOpenCount != null && (
                    <span className="font-medium text-foreground">
                      Carga: {formatOpenWorkload(assignedOpenCount)}
                    </span>
                  )}
                  {assignedAt && (
                    <span title={formatDateTime(assignedAt)}>
                      Asignada {formatElapsedSince(assignedAt)}
                    </span>
                  )}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-foreground">
                Sin asignar
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                En cola de soporte
              </p>
            </>
          )}
        </div>
      </div>

      {isAnnulled ? (
        <p className="mt-3 text-xs text-muted-foreground">
          La queja está anulada; la asignación es de solo lectura.
        </p>
      ) : (
        <>
          {!canManage && (
            <p className="mt-3 text-xs text-muted-foreground">
              Solo soporte o administración puede reasignar esta queja.
            </p>
          )}

          {canManage && (
            <>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant={assignedTo ? 'secondary' : 'primary'}
              size="sm"
              onClick={onAssignClick}
              disabled={isFinalized}
              leftIcon={<UserPlus size={15} aria-hidden="true" />}
            >
              {assignedTo ? 'Reasignar' : 'Asignar'}
            </Button>
            {assignedTo && canUnassignNow && (
              <Button
                variant="outline"
                size="sm"
                onClick={onUnassignClick}
                leftIcon={<UserMinus size={15} aria-hidden="true" />}
              >
                Desasignar
              </Button>
            )}
          </div>

          <div className="mt-3 border-t border-border pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={onAssignLeast}
                isLoading={leastPending}
                disabled={
                  !leastLoaded ||
                  workloadLoading ||
                  workloadError ||
                  isFinalized ||
                  alreadyLeastLoaded
                }
                leftIcon={<UserCheck size={15} aria-hidden="true" />}
              >
                Asignar al de menor carga
              </Button>
              {leastLoaded && (
                <span className="text-xs text-muted-foreground">
                  {fullName(leastLoaded)} ·{' '}
                  {formatOpenWorkload(leastLoadedOpen)}
                </span>
              )}
            </div>

            {workloadLoading && (
              <p
                className="mt-2 text-xs text-muted-foreground"
                aria-live="polite"
              >
                Calculando carga…
              </p>
            )}
            {workloadError && (
              <div
                role="alert"
                className="mt-2 flex flex-wrap items-center gap-2 text-sm text-destructive"
              >
                <span>No se pudo calcular la carga de los agentes.</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onRetryWorkload}
                >
                  Reintentar
                </Button>
              </div>
            )}
            {!workloadLoading && !workloadError && !leastLoaded && (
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
                className={cn(
                  'mt-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-sm font-medium text-destructive-strong',
                )}
              >
                {assignError}
              </p>
            )}
          </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
