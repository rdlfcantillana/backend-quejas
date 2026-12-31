import { Skeleton } from './Skeleton';

export function RouteFallback() {
  return (
    <div
      className="flex min-h-dvh items-center justify-center bg-background px-6"
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label="Cargando página"
    >
      <span className="sr-only">Cargando página…</span>
      <div className="w-full max-w-sm space-y-4">
        <Skeleton className="mx-auto size-9 rounded-md" />
        <Skeleton className="mx-auto h-5 w-44 max-w-full" />
        <Skeleton className="mx-auto h-3 w-56 max-w-full" />
        <div className="space-y-2 pt-3">
          <Skeleton className="h-11 w-full rounded-md" />
          <Skeleton className="h-11 w-full rounded-md" />
          <Skeleton className="h-11 w-full rounded-md" />
        </div>
      </div>
    </div>
  );
}
