import type {
  HTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-lg border border-border bg-card shadow-card">
      <table className={cn('w-full min-w-[560px]', className)} {...props} />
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
        'border-b border-border bg-surface-container-low/70 text-muted-foreground',
        sticky &&
          'sticky top-0 z-10 bg-surface-container-low backdrop-blur supports-[backdrop-filter]:bg-surface-container-low/95',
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
        'h-[3.3125rem] transition-colors hover:bg-surface-container-low/60 focus-within:bg-surface-container-low/60 motion-reduce:transition-none',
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
        'h-11 whitespace-nowrap px-4 text-left align-middle text-label-caps uppercase text-muted-foreground',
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
        'whitespace-nowrap px-4 py-1 align-middle text-sm tabular-nums text-foreground',
        className,
      )}
      {...props}
    />
  );
}
