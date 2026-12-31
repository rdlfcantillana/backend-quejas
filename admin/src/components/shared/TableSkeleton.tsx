import { cn } from '@/lib/cn';
import { Skeleton } from './Skeleton';

const CELL_WIDTHS = ['w-2/3', 'w-1/2', 'w-3/5', 'w-2/5', 'w-1/2', 'w-3/4', 'w-1/3'];

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  className?: string;
}

/** Esqueleto de tabla: cabecera tenue y filas de 40 px, como la tabla real. */
export function TableSkeleton({ rows = 5, columns = 5, className }: TableSkeletonProps) {
  const cols = Array.from({ length: columns });
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={cn(
        'overflow-hidden rounded-lg border border-border bg-card shadow-card',
        className,
      )}
    >
      <span className="sr-only">Cargando…</span>
      <div className="hidden h-10 items-center gap-4 border-b border-border bg-surface-container-low px-4 lg:flex">
        {cols.map((_, index) => (
          <div key={index} className={index === 0 ? 'flex-[2]' : 'flex-1'}>
            <Skeleton className="h-2.5 w-16 max-w-full bg-surface-container-high" />
          </div>
        ))}
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, row) => (
          <div key={row} className="flex h-11 items-center gap-4 px-4 lg:h-10">
            {cols.map((_, col) => (
              <div key={col} className={col === 0 ? 'flex-[2]' : 'flex-1'}>
                <Skeleton
                  className={cn(
                    'h-3 max-w-full',
                    CELL_WIDTHS[(row + col) % CELL_WIDTHS.length],
                  )}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Esqueleto de tarjetas apiladas: réplica de la vista móvil de las listas. */
export function CardListSkeleton({
  items = 3,
  className,
}: {
  items?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={cn('space-y-2.5 lg:hidden', className)}
    >
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: items }).map((_, index) => (
        <div
          key={index}
          className="rounded-lg border border-border bg-card p-4 shadow-card"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/2 max-w-full" />
              <Skeleton className="h-3 w-1/3 max-w-full" />
            </div>
            <div className="flex shrink-0 gap-1.5">
              <Skeleton className="h-5 w-16 rounded-sm" />
              <Skeleton className="h-5 w-12 rounded-sm" />
            </div>
          </div>
          <div className="mt-3 space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Esqueleto de lista con filas simples (notificaciones, últimas quejas). */
export function ListSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={cn('divide-y divide-border', className)}
    >
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
          <Skeleton className="size-2.5 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton
              className={cn(
                'h-3.5 max-w-full',
                index % 2 === 0 ? 'w-2/3' : 'w-1/2',
              )}
            />
            <Skeleton className="h-3 w-28 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
