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
        'surface-glow flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/60 px-6 py-14 text-center',
        className,
      )}
    >
      <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground ring-4 ring-primary-soft/40">
        <Icon size={24} aria-hidden="true" />
      </span>
      <h3 className="text-balance font-display text-headline-sm text-foreground">{title}</h3>
      <p className="mt-1.5 max-w-sm text-pretty text-body-md text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
