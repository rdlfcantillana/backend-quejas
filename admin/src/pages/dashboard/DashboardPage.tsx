import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Inbox,
  RotateCcw,
  Star,
  TriangleAlert,
} from 'lucide-react';
import {
  getComplaintAnalytics,
  getComplaintStats,
  listAssignedComplaints,
  listComplaints,
} from '@/api/complaints';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import {
  Table,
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
  barPercent,
  formatAverageRating,
  formatResolutionHours,
  shortDateLabel,
} from '@/lib/analytics';
import { formatDate } from '@/lib/date';
import { fullName } from '@/lib/format';
import { statusBadgeTone, statusLabel } from '@/lib/labels';
import { canManageComplaints } from '@/lib/roles';
import { useAuthStore } from '@/stores/auth.store';
import type { ComplaintAnalytics } from '@/types';

function AnalyticsSection({ data }: { data: ComplaintAnalytics }) {
  const maxTipo = Math.max(1, ...data.porTipo.map((item) => item.count));
  const maxSerie = Math.max(1, ...data.serieUltimos14Dias.map((item) => item.count));

  return (
    <section aria-label="Analítica" className="min-w-0">
      <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-3">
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
        <Card className="min-w-0 p-4 sm:p-6">
          <h3 className="font-display text-headline-sm text-foreground">Quejas por tipo</h3>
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
                    className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted"
                    aria-hidden="true"
                  >
                    <div
                      className="h-2 rounded-full bg-primary"
                      style={{ width: `${barPercent(item.count, maxTipo)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="min-w-0 p-4 sm:p-6">
          <h3 className="font-display text-headline-sm text-foreground">Quejas por agente</h3>
          {data.porAgente.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Ningún agente tiene quejas asignadas.
            </p>
          ) : (
            <div className="mt-4 min-w-0 max-w-full">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agente</TableHead>
                    <TableHead className="text-right">Asignadas</TableHead>
                    <TableHead className="text-right">Resueltas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.porAgente.map((agent) => (
                    <TableRow key={agent.id}>
                      <TableCell>{fullName(agent)}</TableCell>
                      <TableCell className="text-right">{agent.asignadas}</TableCell>
                      <TableCell className="text-right">{agent.resueltas}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-4 min-w-0 p-4 sm:p-6">
        <h3 className="font-display text-headline-sm text-foreground">
          Quejas en los últimos 14 días
        </h3>
        <div
          role="list"
          aria-label="Quejas creadas por día en los últimos 14 días"
          className="mt-4 grid grid-cols-[repeat(7,minmax(0,1fr))] gap-2 sm:grid-cols-[repeat(14,minmax(0,1fr))]"
        >
          {data.serieUltimos14Dias.map((point) => (
            <div
              key={point.date}
              role="listitem"
              className="flex min-w-0 flex-col items-center gap-1"
            >
              <div className="flex h-24 w-full items-end justify-center">
                <div
                  role="img"
                  aria-label={`${point.date}: ${point.count} quejas`}
                  className={
                    point.count > 0
                      ? 'w-full max-w-6 rounded-t-sm bg-primary'
                      : 'w-full max-w-6 rounded-t-sm bg-muted'
                  }
                  style={{
                    height:
                      point.count > 0
                        ? `${Math.max(4, barPercent(point.count, maxSerie))}%`
                        : '2px',
                  }}
                />
              </div>
              <span
                aria-hidden="true"
                className="hidden text-[0.625rem] tabular-nums text-muted-foreground sm:block"
              >
                {shortDateLabel(point.date)}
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

  const analyticsQuery = useQuery({
    queryKey: ['analytics'],
    queryFn: getComplaintAnalytics,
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
        <div className="grid-fluid gap-4 sm:grid-cols-2! lg:grid-cols-3! xl:grid-cols-5!">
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
            value={stats?.porEstado.PENDIENTE ?? 0}
            icon={Clock}
            tone="amber"
            isLoading={statsQuery.isLoading}
          />
          <StatCard
            label="En proceso"
            value={stats?.porEstado.EN_PROCESO ?? 0}
            icon={Inbox}
            tone="cyan"
            isLoading={statsQuery.isLoading}
          />
          <StatCard
            label="Realizadas"
            value={stats?.porEstado.REALIZADO ?? 0}
            icon={CheckCircle2}
            tone="primary"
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
          <div className="mt-6 flex items-center justify-between gap-3">
            <h2 className="font-display text-headline-md text-foreground">Analítica</h2>
          </div>
          {analyticsQuery.isLoading ? (
            <Card className="mt-4 p-4 sm:p-6">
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
        <CardHeader className="border-b border-border pb-4">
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
                  <Badge tone={statusBadgeTone(complaint.status)} className="self-start sm:self-auto">
                    {statusLabel(complaint.status)}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
