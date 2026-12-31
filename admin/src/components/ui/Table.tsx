import type {
  HTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-lg border border-border bg-card shadow-card lg:overflow-visible">
      <table className={cn('w-full min-w-[560px] border-collapse', className)} {...props} />
    </div>
  );
}

export interface TableHeaderProps extends HTMLAttributes<HTMLTableSectionElement> {
  sticky?: boolean;
}

export function TableHeader({ className, sticky, ...props }: TableHeaderProps) {
  return (
    <thead
      className={cn(
        'border-b border-border bg-surface-container-low text-muted-foreground',
        // El shell tiene 20 px de padding superior: el encabezado se pega al borde
        // del área de desplazamiento (top-0) compensando ese relleno.
        sticky && 'sticky -top-5 z-10 bg-surface-container-low',
        className,
      )}
      {...props}
    />
  );
}

export function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('divide-y divide-border', className)} {...props} />;
}

export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        'h-10 transition-colors hover:bg-surface-container-low/70 focus-within:bg-surface-container-low/70 motion-reduce:transition-none',
        className,
      )}
      {...props}
    />
  );
}

export function TableHead({
  className,
  scope = 'col',
  ...props
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope={scope}
      className={cn(
        'h-9 whitespace-nowrap px-3 text-left align-middle text-xs font-semibold text-muted-foreground first:pl-4 last:pr-4',
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        'whitespace-nowrap px-3 py-1.5 align-middle text-sm tabular-nums text-foreground first:pl-4 last:pr-4',
        className,
      )}
      {...props}
    />
  );
}
