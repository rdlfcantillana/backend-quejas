import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Inbox,
  TriangleAlert,
} from 'lucide-react';
import { getComplaintStats, listAssignedComplaints, listComplaints } from '@/api/complaints';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingState } from '@/components/shared/LoadingState';
import { formatDate } from '@/lib/date';
import { fullName } from '@/lib/format';
import { statusBadgeTone, statusLabel } from '@/lib/labels';
import { canManageComplaints } from '@/lib/roles';
import { useAuthStore } from '@/stores/auth.store';

export function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const role = user?.role ?? null;
  const canManage = canManageComplaints(role);

  const statsQuery = useQuery({
    queryKey: ['complaints', 'stats'],
    queryFn: getComplaintStats,
    refetchInterval: 30_000,
  });

  const latestQuery = useQuery({
    queryKey: ['complaints', 'latest', role],
    queryFn: () =>
      canManage
        ? listComplaints({ page: 1, limit: 5, sort: 'createdAt', order: 'desc' })
        : listAssignedComplaints({ page: 1, limit: 5, sort: 'createdAt', order: 'desc' }),
    refetchInterval: 30_000,
    enabled: Boolean(role),
  });

  const stats = statsQuery.data;
  const latest = latestQuery.data?.data ?? [];

  const retryAll = () => {
    void statsQuery.refetch();
    void latestQuery.refetch();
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
