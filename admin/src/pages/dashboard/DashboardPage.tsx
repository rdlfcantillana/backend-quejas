import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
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
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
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
import { LoadingState } from '@/components/shared/LoadingState';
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
import type { ComplaintAnalytics, Priority } from '@/types';

const PRIORITY_BAR_CLASS: Record<Priority, string> = {
  ALTA: 'bg-destructive',
  MEDIA: 'bg-warning',
  BAJA: 'bg-outline',
};

function AnalyticsSection({ data }: { data: ComplaintAnalytics }) {
  const maxTipo = Math.max(1, ...data.porTipo.map((item) => item.count));
  const maxPrioridad = Math.max(
    1,
    ...PRIORITY_ORDER.map((priority) => data.porPrioridad?.[priority] ?? 0),
  );
  const maxSerie = Math.max(1, ...data.serieUltimos14Dias.map((item) => item.count));

  return (
    <section aria-label="Analítica" className="@container min-w-0">
      <div className="mt-3 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 @5xl:grid-cols-6">
        <StatCard
          label="Vencidas"
          value={data.vencidas}
          icon={TriangleAlert}
          tone="rose"
        />
        <StatCard
          label="Anuladas"
          value={data.anuladas ?? 0}
          icon={Ban}
          tone="neutral"
        />
        <StatCard
          label="Prioridad alta"
          value={data.porPrioridad?.ALTA ?? 0}
          icon={Flag}
          tone="amber"
        />
        <StatCard
          label="Promedio de resolución"
          value={formatResolutionHours(data.promedioResolucionHoras)}
          icon={Clock}
          tone="cyan"
          hint={data.promedioResolucionHoras == null ? 'Sin quejas resueltas aún' : undefined}
        />
        <StatCard
          label="Calificación promedio"
          value={formatAverageRating(data.promedioCalificacion, data.totalCalificadas)}
          icon={Star}
          tone="amber"
          hint={`${data.totalCalificadas} calificadas`}
        />
        <StatCard
          label="Quejas reabiertas"
          value={data.reabiertas}
          icon={RotateCcw}
          tone="rose"
        />
      </div>

      <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="min-w-0 p-4 sm:p-5">
          <h3 className="text-[0.9375rem] font-semibold text-foreground">Quejas por tipo</h3>
          {data.porTipo.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Sin datos por tipo.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.porTipo.map((item) => (
                <li key={item.id}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words text-foreground">{item.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-foreground">
                      {item.count}
                    </span>
                  </div>
                  <div
                    className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-container"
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

        <Card className="min-w-0 p-4 sm:p-5">
          <h3 className="text-[0.9375rem] font-semibold text-foreground">
            Quejas por prioridad
          </h3>
          <ul className="mt-4 space-y-3">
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
                    className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-container"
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

      <Card className="mt-4 min-w-0 p-4 sm:p-5">
        <h3 className="text-[0.9375rem] font-semibold text-foreground">Quejas por agente</h3>
        {data.porAgente.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Ningún agente tiene quejas asignadas.
          </p>
        ) : (
          <div className="-mx-4 mt-3 min-w-0 max-w-full overflow-x-auto sm:-mx-5">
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
                    <TableCell className="pl-4 sm:pl-5">{fullName(agent)}</TableCell>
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

      <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="min-w-0 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="text-[0.9375rem] font-semibold text-foreground">
              Sin asignar más antiguas
            </h3>
            <span className="text-xs tabular-nums text-muted-foreground">
              {data.sinAsignar?.total ?? 0} sin asignar
            </span>
          </div>
          {(data.sinAsignar?.masAntiguas ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              No hay quejas sin asignar.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {(data.sinAsignar?.masAntiguas ?? []).map((item) => {
                const overdue = isOverdue(item.dueAt, 'PENDIENTE');
                return (
                  <li key={item.id}>
                    <Link
                      to={`/complaints/${item.id}`}
                      className="flex flex-col gap-2 rounded-md px-1 py-2.5 transition-colors hover:bg-surface-container-low/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0">
                        <span className="block break-words text-sm font-medium text-foreground">
                          {truncate(item.description, 80)}
                        </span>
                        <span className="mt-1 block font-mono text-[0.6875rem] text-muted-foreground">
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

        <Card className="min-w-0 p-4 sm:p-5">
          <h3 className="text-[0.9375rem] font-semibold text-foreground">
            Top ciudadanos
          </h3>
          {(data.topCiudadanos ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Sin quejas registradas.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {(data.topCiudadanos ?? []).map((citizen) => (
                <li key={citizen.id}>
                  <Link
                    to={`/complaints?createdById=${citizen.id}`}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-md py-2 transition-colors hover:bg-surface-container-low/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
                  >
                    <span className="min-w-0 truncate text-sm font-medium text-foreground">
                      {fullName(citizen)}
                    </span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
                      {citizen.count} queja(s)
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4 min-w-0 p-4 sm:p-5">
        <h3 className="text-[0.9375rem] font-semibold text-foreground">
          Quejas en los últimos 14 días
        </h3>
        <div
          role="list"
          aria-label="Quejas creadas por día en los últimos 14 días"
          className="mt-4 grid grid-cols-[repeat(7,minmax(0,1fr))] gap-x-2 gap-y-4 sm:grid-cols-[repeat(14,minmax(0,1fr))]"
        >
          {data.serieUltimos14Dias.map((point) => (
            <div
              key={point.date}
              role="listitem"
              className="flex min-w-0 flex-col items-center gap-1"
            >
              <div className="flex h-24 w-full items-end justify-center border-b border-border">
                <div
                  role="img"
                  aria-label={`${point.date}: ${point.count} quejas`}
                  className={
                    point.count > 0
                      ? 'w-full max-w-7 rounded-t-sm bg-primary'
                      : 'w-full max-w-7 rounded-t-sm bg-surface-container'
                  }
                  style={{
                    height:
                      point.count > 0
                        ? `${Math.max(5, barPercent(point.count, maxSerie))}%`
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
              <span
                aria-hidden="true"
                className="font-mono text-[0.625rem] font-medium leading-none tabular-nums text-foreground"
              >
                {point.count}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </section>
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
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Total"
            value={stats?.total ?? 0}
            icon={ClipboardList}
            tone="primary"
            hint={stats ? `Últimos 7 días: ${stats.ultimas7Dias}` : undefined}
            isLoading={statsQuery.isLoading}
          />
          <StatCard
            label="Pendientes"
            value={stats?.porEstado?.PENDIENTE ?? 0}
            icon={Clock}
            tone="amber"
            isLoading={statsQuery.isLoading}
          />
          <StatCard
            label="En proceso"
            value={stats?.porEstado?.EN_PROCESO ?? 0}
            icon={Inbox}
            tone="cyan"
            isLoading={statsQuery.isLoading}
          />
          <StatCard
            label="Realizadas"
            value={stats?.porEstado?.REALIZADO ?? 0}
            icon={CheckCircle2}
            tone="primary"
            isLoading={statsQuery.isLoading}
          />
          <StatCard
            label="Anuladas"
            value={stats?.porEstado?.ANULADA ?? 0}
            icon={Ban}
            tone="cyan"
            isLoading={statsQuery.isLoading}
          />
          {canManage ? (
            <StatCard
              label="Sin asignar"
              value={stats?.sinAsignar ?? 0}
              icon={TriangleAlert}
              tone="rose"
              to="/complaints"
              isLoading={statsQuery.isLoading}
            />
          ) : (
            <StatCard
              label="Mis asignadas"
              value={stats?.total ?? 0}
              icon={ClipboardList}
              tone="rose"
              to="/my-complaints"
              isLoading={statsQuery.isLoading}
            />
          )}
        </div>
      )}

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
            <Card className="mt-4 p-4 sm:p-5">
              <LoadingState />
            </Card>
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

      <Card className="mt-6 overflow-hidden">
        <CardHeader className="border-b border-border pb-3 pt-4">
          <CardTitle>Últimas quejas</CardTitle>
        </CardHeader>

        {latestQuery.isLoading ? (
          <div className="px-4 pb-4 sm:px-6">
            <LoadingState />
          </div>
        ) : latestQuery.isError ? (
          <div className="p-4 sm:p-6">
            <ErrorState
              title="No se pudieron cargar las quejas"
              message="Revisa tu conexión e inténtalo de nuevo."
              onRetry={retryAll}
            />
          </div>
        ) : latest.length === 0 ? (
          <div className="p-4 sm:p-6">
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
                  className="flex flex-col gap-2 px-4 py-4 transition-colors hover:bg-surface-container-low/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {complaint.type.name}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {fullName(complaint.createdBy)} · {formatDate(complaint.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Badge tone={priorityBadgeTone(complaint.priority)}>
                      {priorityLabel(complaint.priority)}
                    </Badge>
                    <Badge tone={statusBadgeTone(complaint.status)} className="self-start sm:self-auto">
                      {statusLabel(complaint.status)}
                    </Badge>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
