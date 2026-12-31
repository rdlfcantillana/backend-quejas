import { Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  title?: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title = 'No hay datos',
  description = 'No se encontraron registros',
  icon: Icon = Inbox,
  action,
  className,
}: Props) {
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
