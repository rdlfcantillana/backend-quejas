import { Skeleton } from './Skeleton';

export function LoadingState() {
  return (
    <div className="space-y-4 py-4" aria-busy="true" aria-live="polite" aria-label="Cargando">
      <span className="sr-only">Cargando contenido…</span>

      <div className="rounded-lg border border-border bg-card p-4 shadow-card sm:p-6">
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
        <div className="mt-5 space-y-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      </div>

      <Skeleton className="h-24 w-full rounded-lg" />

      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </div>
    </div>
  );
}
