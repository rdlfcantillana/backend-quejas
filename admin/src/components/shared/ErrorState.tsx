import type { ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface Props {
  title?: string;
  message?: string;
  onRetry?: () => void;
  action?: ReactNode;
}

export function ErrorState({
  title = 'Algo salió mal',
  message = 'Ha ocurrido un error',
  onRetry,
  action,
}: Props) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-destructive/30 bg-destructive-soft/40 px-6 py-14 text-center"
    >
      <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-destructive-soft text-destructive ring-4 ring-destructive/10">
        <AlertTriangle size={24} aria-hidden="true" />
      </span>
      <h3 className="text-balance font-display text-headline-sm text-foreground">{title}</h3>
      <p className="mt-1.5 max-w-sm text-pretty text-body-md text-muted-foreground">{message}</p>
      {(onRetry || action) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {onRetry && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onRetry}
              leftIcon={<RefreshCw size={14} aria-hidden="true" />}
            >
              Reintentar
            </Button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
