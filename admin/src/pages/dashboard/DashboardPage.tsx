import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  Flag,
  Inbox,
  RotateCcw,
  Star,
  TriangleAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  exportAnalyticsCsv,
  getComplaintAnalytics,
  getComplaintStats,
  listAssignedComplaints,
  listComplaints,
} from '@/api/complaints';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardTitle } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatCard } from '@/components/ui/StatCard';
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Skeleton } from '@/components/shared/Skeleton';
import { ListSkeleton } from '@/components/shared/TableSkeleton';
import {
  ANALYTICS_RANGE_OPTIONS,
  analyticsRangeParams,
  barPercent,
  formatAverageRating,
  formatResolutionHours,
  shortDateLabel,
  type AnalyticsRange,
} from '@/lib/analytics';
import { getErrorMessage } from '@/lib/apiError';
import { exportAnalyticsFilename, isOverdue } from '@/lib/complaints';
import { formatDate } from '@/lib/date';
import { triggerBlobDownload } from '@/lib/download';
import { fullName, truncate } from '@/lib/format';
import {
  PRIORITY_ORDER,
  priorityBadgeTone,
  priorityLabel,
  statusBadgeTone,
  statusLabel,
} from '@/lib/labels';
import { canManageComplaints } from '@/lib/roles';
import { useAuthStore } from '@/stores/auth.store';
import type { ComplaintAnalytics, ComplaintStats, Priority } from '@/types';
import { cn } from '@/lib/cn';

const PRIORITY_BAR_CLASS: Record<Priority, string> = {
  ALTA: 'bg-destructive',
  MEDIA: 'bg-warning',
  BAJA: 'bg-outline',
};

const STATE_SEGMENTS: Array<{
  key: 'PENDIENTE' | 'EN_PROCESO' | 'REALIZADO' | 'ANULADA';
  label: string;
  className: string;
}> = [
  { key: 'PENDIENTE', label: 'Pendientes', className: 'bg-warning' },
  { key: 'EN_PROCESO', label: 'En proceso', className: 'bg-info' },
  { key: 'REALIZADO', label: 'Realizadas', className: 'bg-success' },
  { key: 'ANULADA', label: 'Anuladas', className: 'bg-outline-variant' },
];

function FlowPanel({
  stats,
  isLoading,
  canManage,
}: {
  stats: ComplaintStats | undefined;
  isLoading: boolean;
  canManage: boolean;
}) {
  const total = stats?.total ?? 0;
  const distribution = STATE_SEGMENTS.map((segment) => ({
    ...segment,
    count: stats?.porEstado?.[segment.key] ?? 0,
  }));
  const summary = distribution
    .map((segment) => `${segment.label} ${segment.count}`)
    .join(', ');

  return (
    <Card className="overflow-hidden">
      <div className="grid lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
        <div className="flex flex-col justify-between gap-5 p-4 sm:p-5">
          <div>
            <p className="text-[0.8125rem] font-medium text-muted-foreground">
              Total de quejas
            </p>
            {isLoading ? (
              <Skeleton className="mt-2 h-11 w-24" />
            ) : (
              <p className="mt-1 font-display text-[2.75rem] font-extrabold leading-none tracking-tight tabular-nums text-foreground">
                {total}
              </p>
            )}
            {isLoading ? (
              <Skeleton className="mt-2.5 h-3 w-28" />
            ) : (
              <p className="mt-2.5 text-xs tabular-nums text-muted-foreground">
                Últimos 7 días: {stats?.ultimas7Dias ?? 0}
              </p>
            )}
          </div>
          {total > 0 && (
            <div
              role="img"
              aria-label={`Composición por estado: ${summary}`}
              className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-container"
            >
              {distribution
                .filter((segment) => segment.count > 0)
                .map((segment) => (
                  <span
                    key={segment.key}
                    className={cn('h-full', segment.className)}
                    style={{ width: `${(segment.count / total) * 100}%` }}
                  />
                ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-3 lg:grid-cols-5 lg:border-l lg:border-t-0">
          <StatCard
            variant="cell"
            label="Pendientes"
            value={stats?.porEstado?.PENDIENTE ?? 0}
            icon={Clock}
            tone="neutral"
            isLoading={isLoading}
          />
          <StatCard
            variant="cell"
            label="En proceso"
            value={stats?.porEstado?.EN_PROCESO ?? 0}
            icon={Inbox}
            tone="neutral"
            isLoading={isLoading}
          />
          <StatCard
            variant="cell"
            label="Realizadas"
            value={stats?.porEstado?.REALIZADO ?? 0}
            icon={CheckCircle2}
            tone="neutral"
            isLoading={isLoading}
          />
          <StatCard
            variant="cell"
            label="Anuladas"
            value={stats?.porEstado?.ANULADA ?? 0}
            icon={Ban}
            tone="neutral"
            isLoading={isLoading}
          />
          {canManage ? (
            <StatCard
              variant="cell"
              label="Sin asignar"
              value={stats?.sinAsignar ?? 0}
              icon={TriangleAlert}
              tone={(stats?.sinAsignar ?? 0) > 0 ? 'amber' : 'neutral'}
              to="/complaints"
              isLoading={isLoading}
            />
          ) : (
            <StatCard
              variant="cell"
              label="Mis asignadas"
              value={stats?.total ?? 0}
              icon={ClipboardList}
              tone="neutral"
              to="/my-complaints"
              isLoading={isLoading}
            />
          )}
          <div aria-hidden="true" className="hidden bg-card max-lg:block" />
        </div>
      </div>
    </Card>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="mt-4 space-y-4" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando analítica…</span>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border shadow-card sm:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="bg-card p-3.5 sm:p-4">
            <Skeleton className="h-3 w-20 max-w-full" />
            <Skeleton className="mt-3 h-6 w-12" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-lg border border-border bg-card p-4 shadow-card sm:p-5 lg:col-span-7">
          <Skeleton className="h-4 w-48 max-w-full" />
          <Skeleton className="mt-5 h-24 w-full rounded-md" />
        </div>
        <div className="rounded-lg border border-border bg-card p-4 shadow-card sm:p-5 lg:col-span-5">
          <Skeleton className="h-4 w-36 max-w-full" />
          <div className="mt-5 space-y-3.5">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5 lg:col-span-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
        </div>
        <div className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5 lg:col-span-7">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      </div>
    </div>
  );
}

function AnalyticsSection({ data }: { data: ComplaintAnalytics }) {
  const maxTipo = Math.max(1, ...data.porTipo.map((item) => item.count));
  const maxPrioridad = Math.max(
    1,
    ...PRIORITY_ORDER.map((priority) => data.porPrioridad?.[priority] ?? 0),
  );
  const maxSerie = Math.max(1, ...data.serieUltimos14Dias.map((item) => item.count));
  const totalSerie = data.serieUltimos14Dias.reduce((sum, point) => sum + point.count, 0);
  const highPriorityCount = data.porPrioridad?.ALTA ?? 0;

  return (
    <div className="mt-3 min-w-0 @container">
      <Card className="overflow-hidden p-0">
        <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 xl:grid-cols-6">
          <StatCard
            variant="cell"
            label="Vencidas"
            value={data.vencidas}
            icon={TriangleAlert}
            tone={data.vencidas > 0 ? 'rose' : 'neutral'}
          />
          <StatCard
            variant="cell"
            label="Anuladas"
            value={data.anuladas ?? 0}
            icon={Ban}
            tone="neutral"
          />
          <StatCard
            variant="cell"
            label="Prioridad alta"
            value={data.porPrioridad?.ALTA ?? 0}
            icon={Flag}
            tone={highPriorityCount > 0 ? 'amber' : 'neutral'}
          />
          <StatCard
            variant="cell"
            label="Promedio de resolución"
            value={formatResolutionHours(data.promedioResolucionHoras)}
            icon={Clock}
            tone="neutral"
            hint={
              data.promedioResolucionHoras == null ? 'Sin quejas resueltas aún' : undefined
            }
          />
          <StatCard
            variant="cell"
            label="Calificación promedio"
            value={formatAverageRating(data.promedioCalificacion, data.totalCalificadas)}
            icon={Star}
            tone="neutral"
            hint={`${data.totalCalificadas} calificadas`}
          />
          <StatCard
            variant="cell"
            label="Quejas reabiertas"
            value={data.reabiertas}
            icon={RotateCcw}
            tone="neutral"
          />
        </div>
      </Card>

      <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="min-w-0 p-4 sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="font-display text-headline-sm text-foreground">
              Quejas en los últimos 14 días
            </h3>
            <span className="text-xs tabular-nums text-muted-foreground">
              {totalSerie} en el periodo
            </span>
          </div>
          <div
            role="list"
            aria-label="Quejas creadas por día en los últimos 14 días"
            className="mt-4 grid grid-cols-[repeat(7,minmax(0,1fr))] gap-x-2 gap-y-4 sm:grid-cols-[repeat(14,minmax(0,1fr))] sm:gap-x-3"
          >
            {data.serieUltimos14Dias.map((point) => (
              <div
                key={point.date}
                role="listitem"
                className="flex min-w-0 flex-col items-center gap-1.5"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'font-mono text-[0.625rem] font-medium leading-none tabular-nums',
                    point.count > 0 ? 'text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {point.count}
                </span>
                <div className="flex h-24 w-full items-end justify-center border-b border-border">
                  <div
                    role="img"
                    aria-label={`${point.date}: ${point.count} quejas`}
                    className={
                      point.count > 0
                        ? 'w-full max-w-6 rounded-t-[3px] bg-primary'
                        : 'w-full max-w-6 rounded-t-[3px] bg-surface-container'
                    }
                    style={{
                      height:
                        point.count > 0
                          ? `${Math.max(8, barPercent(point.count, maxSerie))}%`
                          : '2px',
                    }}
                  />
                </div>
                <span
                  aria-hidden="true"
                  className="hidden font-mono text-[0.625rem] leading-none tabular-nums text-muted-foreground sm:block"
                >
                  {shortDateLabel(point.date)}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="min-w-0 p-4 sm:p-5 lg:col-span-5">
          <h3 className="font-display text-headline-sm text-foreground">
            Quejas por prioridad
          </h3>
          <ul className="mt-4 space-y-3.5">
            {PRIORITY_ORDER.map((priority) => {
              const count = data.porPrioridad?.[priority] ?? 0;
              return (
                <li key={priority}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <Badge tone={priorityBadgeTone(priority)}>
                      {priorityLabel(priority)}
                    </Badge>
                    <span className="shrink-0 font-semibold tabular-nums text-foreground">
                      {count}
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-container"
                    aria-hidden="true"
                  >
                    <div
                      className={`h-1.5 rounded-full ${PRIORITY_BAR_CLASS[priority]}`}
                      style={{ width: `${barPercent(count, maxPrioridad)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="min-w-0 p-4 sm:p-5 lg:col-span-5">
          <h3 className="font-display text-headline-sm text-foreground">Quejas por tipo</h3>
          {data.porTipo.length === 0 ? (
            <EmptyState
              variant="inline"
              title="Sin datos por tipo"
              description="Las quejas aparecerán aquí cuando se registren en el rango elegido."
              className="mt-3"
            />
          ) : (
            <ul className="mt-4 space-y-3.5">
              {data.porTipo.map((item) => (
                <li key={item.id}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words text-foreground">{item.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-foreground">
                      {item.count}
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-container"
                    aria-hidden="true"
                  >
                    <div
                      className="h-1.5 rounded-full bg-primary"
                      style={{ width: `${barPercent(item.count, maxTipo)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="min-w-0 overflow-hidden p-0 lg:col-span-7">
          <div className="border-b border-border px-4 py-3.5 sm:px-5">
            <h3 className="font-display text-headline-sm text-foreground">
              Quejas por agente
            </h3>
          </div>
          {data.porAgente.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                variant="inline"
                title="Sin carga asignada"
                description="Ningún agente tiene quejas asignadas."
              />
            </div>
          ) : (
            <div className="max-w-full overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse">
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4 sm:pl-5">Agente</TableHead>
                    <TableHead className="text-right">Asignadas</TableHead>
                    <TableHead className="text-right">Resueltas</TableHead>
                    <TableHead className="pr-4 text-right sm:pr-5">Vencidas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.porAgente.map((agent) => (
                    <TableRow key={agent.id}>
                      <TableCell className="pl-4 font-medium sm:pl-5">
                        {fullName(agent)}
                      </TableCell>
                      <TableCell className="text-right">{agent.asignadas}</TableCell>
                      <TableCell className="text-right">{agent.resueltas}</TableCell>
                      <TableCell className="pr-4 text-right sm:pr-5">
                        {agent.vencidas ?? 0}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="min-w-0 p-4 sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-headline-sm text-foreground">
              Sin asignar más antiguas
            </h3>
            <span className="text-xs tabular-nums text-muted-foreground">
              {data.sinAsignar?.total ?? 0} sin asignar
            </span>
          </div>
          {(data.sinAsignar?.masAntiguas ?? []).length === 0 ? (
            <EmptyState
              variant="inline"
              icon={CheckCircle2}
              title="Nada pendiente de asignar"
              description="Todas las quejas del rango tienen responsable."
              className="mt-3"
            />
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {(data.sinAsignar?.masAntiguas ?? []).map((item) => {
                const overdue = isOverdue(item.dueAt, 'PENDIENTE');
                return (
                  <li key={item.id}>
                    <Link
                      to={`/complaints/${item.id}`}
                      className="flex flex-col gap-2 rounded-md px-2 py-2.5 transition-colors hover:bg-surface-container-low/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0">
                        <span className="block break-words text-sm font-medium text-foreground">
                          {truncate(item.description, 80)}
                        </span>
                        <span className="mt-1 block font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                          {formatDate(item.createdAt)} · Vence:{' '}
                          {item.dueAt ? formatDate(item.dueAt) : '-'}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <Badge tone={priorityBadgeTone(item.priority)}>
                          {priorityLabel(item.priority)}
                        </Badge>
                        {overdue && <Badge tone="danger">Vencida</Badge>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="min-w-0 p-4 sm:p-5 lg:col-span-5">
          <h3 className="font-display text-headline-sm text-foreground">Top ciudadanos</h3>
          {(data.topCiudadanos ?? []).length === 0 ? (
            <EmptyState
              variant="inline"
              icon={Inbox}
              title="Sin quejas registradas"
              description="Cuando la ciudadanía reporte, verás aquí quién más lo hace."
              className="mt-3"
            />
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {(data.topCiudadanos ?? []).map((citizen) => (
                <li key={citizen.id}>
                  <Link
                    to={`/complaints?createdById=${citizen.id}`}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-md px-2 py-2 transition-colors hover:bg-surface-container-low/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring motion-reduce:transition-none"
                  >
                    <span className="min-w-0 truncate text-sm font-medium text-foreground">
                      {fullName(citizen)}
                    </span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
                      {citizen.count} {citizen.count === 1 ? 'queja' : 'quejas'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const role = user?.role ?? null;
  const canManage = canManageComplaints(role);
  const [range, setRange] = useState<AnalyticsRange>('all');
  const [exporting, setExporting] = useState(false);

  const statsQuery = useQuery({
    queryKey: ['complaints', 'stats'],
    queryFn: getComplaintStats,
    refetchInterval: 60_000,
  });

  const latestQuery = useQuery({
    queryKey: ['complaints', 'latest', role],
    queryFn: () =>
      canManage
        ? listComplaints({ page: 1, limit: 5, sort: 'createdAt', order: 'desc' })
        : listAssignedComplaints({ page: 1, limit: 5, sort: 'createdAt', order: 'desc' }),
    refetchInterval: 60_000,
    enabled: Boolean(role),
  });

  // Prefijo invalidado por realtime: queryKey: ['analytics']
  const analyticsQuery = useQuery({
    queryKey: ['analytics', range],
    queryFn: () => getComplaintAnalytics(analyticsRangeParams(range)),
    refetchInterval: 60_000,
    enabled: canManage,
  });

  const stats = statsQuery.data;
  const latest = latestQuery.data?.data ?? [];

  const retryAll = () => {
    void statsQuery.refetch();
    void latestQuery.refetch();
    if (canManage) void analyticsQuery.refetch();
  };

  const handleExportAnalytics = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await exportAnalyticsCsv(analyticsRangeParams(range));
      triggerBlobDownload(blob, exportAnalyticsFilename());
      toast.success('Analítica exportada');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Resumen de las quejas ciudadanas y actividad reciente."
      />

      {statsQuery.isError ? (
        <ErrorState
          title="No se pudieron cargar los indicadores"
          message="Revisa tu conexión e inténtalo de nuevo."
          onRetry={retryAll}
        />
      ) : (
        <FlowPanel stats={stats} isLoading={statsQuery.isLoading} canManage={canManage} />
      )}

      <Card className="mt-4 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <CardTitle>Últimas quejas</CardTitle>
          <Link
            to={canManage ? '/complaints' : '/my-complaints'}
            className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-[0.8125rem] font-semibold text-primary underline-offset-4 transition-colors hover:bg-primary-soft/60 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
          >
            Ver bandeja
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </div>

        {latestQuery.isLoading ? (
          <ListSkeleton rows={4} />
        ) : latestQuery.isError ? (
          <div className="p-4 sm:p-5">
            <ErrorState
              title="No se pudieron cargar las quejas"
              message="Revisa tu conexión e inténtalo de nuevo."
              onRetry={retryAll}
            />
          </div>
        ) : latest.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              title="Aún no hay quejas"
              description="Cuando un ciudadano registre una queja, aparecerá aquí."
            />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {latest.map((complaint) => (
              <li key={complaint.id}>
                <Link
                  to={`/complaints/${complaint.id}`}
                  className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-surface-container-low/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {complaint.description}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                      <span>{complaint.type.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{fullName(complaint.createdBy)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[0.6875rem] tabular-nums">
                        {formatDate(complaint.createdAt)}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Badge tone={priorityBadgeTone(complaint.priority)}>
                      {priorityLabel(complaint.priority)}
                    </Badge>
                    <Badge tone={statusBadgeTone(complaint.status)}>
                      {statusLabel(complaint.status)}
                    </Badge>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {canManage && (
        <>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-headline-md text-foreground">Analítica</h2>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <SegmentedControl
                ariaLabel="Rango de fechas de la analítica"
                options={ANALYTICS_RANGE_OPTIONS}
                value={range}
                onChange={(value) => setRange(value as AnalyticsRange)}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleExportAnalytics()}
                isLoading={exporting}
                leftIcon={<Download size={15} aria-hidden="true" />}
              >
                Exportar analítica CSV
              </Button>
            </div>
          </div>
          {analyticsQuery.isLoading ? (
            <AnalyticsSkeleton />
          ) : analyticsQuery.isError ? (
            <div className="mt-4">
              <ErrorState
                title="No se pudo cargar la analítica"
                message="Revisa tu conexión e inténtalo de nuevo."
                onRetry={() => void analyticsQuery.refetch()}
              />
            </div>
          ) : analyticsQuery.data ? (
            <AnalyticsSection data={analyticsQuery.data} />
          ) : null}
        </>
      )}
    </div>
  );
}
