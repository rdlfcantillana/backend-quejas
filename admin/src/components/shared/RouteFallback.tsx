import { Skeleton } from './Skeleton';

export function RouteFallback() {
  return (
    <div
      className="flex min-h-screen min-h-dvh items-start justify-center bg-background px-4 pb-16 pt-24 sm:pt-28"
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label="Cargando página"
    >
      <span className="sr-only">Cargando página…</span>
      <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-card sm:p-8">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-4 w-72 max-w-full" />
        <div className="space-y-3 pt-2">
          <Skeleton className="h-11 w-full rounded-md" />
          <Skeleton className="h-11 w-full rounded-md" />
          <Skeleton className="h-11 w-full rounded-md" />
        </div>
        <Skeleton className="h-10 w-full rounded-md" />
      </div>
    </div>
  );
}
