import { Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  title?: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  /** `inline` es la variante compacta para huecos dentro de tarjetas y gráficas. */
  variant?: 'panel' | 'inline';
  className?: string;
}

export function EmptyState({
  title = 'No hay datos',
  description = 'No se encontraron registros',
  icon: Icon = Inbox,
  action,
  variant = 'panel',
  className,
}: Props) {
  if (variant === 'inline') {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border bg-surface-container-low/40 px-4 py-6 text-center',
          className,
        )}
      >
        <span className="mb-1 flex size-8 items-center justify-center rounded-md bg-card text-muted-foreground">
          <Icon size={16} aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description && (
          <p className="max-w-xs text-pretty text-xs leading-snug text-muted-foreground">
            {description}
          </p>
        )}
        {action && <div className="mt-2">{action}</div>}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-outline-variant bg-surface-container-low/50 px-6 py-12 text-center',
        className,
      )}
    >
      <span className="mb-3.5 flex size-11 items-center justify-center rounded-md border border-border bg-card text-muted-foreground">
        <Icon size={20} aria-hidden="true" />
      </span>
      <h3 className="text-balance font-display text-headline-sm text-foreground">{title}</h3>
      <p className="mt-1 max-w-sm text-pretty text-sm leading-snug text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
