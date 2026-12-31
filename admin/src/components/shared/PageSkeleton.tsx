import { Skeleton } from './Skeleton';

/** Esqueleto de página para rutas diferidas: cabecera, tira de métricas y panel. */
export function PageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="space-y-5">
      <span className="sr-only">Cargando página…</span>
      <div className="space-y-2">
        <Skeleton className="h-6 w-48 max-w-full" />
        <Skeleton className="h-3.5 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border shadow-card sm:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="space-y-3 bg-card p-4">
            <Skeleton className="h-3 w-20 max-w-full" />
            <Skeleton className="h-6 w-12" />
          </div>
        ))}
      </div>
      <div className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    </div>
  );
}
