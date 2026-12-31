import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/api/notifications';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Pagination } from '@/components/shared/Pagination';
import { ListSkeleton } from '@/components/shared/TableSkeleton';
import { UpdatedAgo } from '@/components/shared/UpdatedAgo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs } from '@/components/ui/Tabs';
import { usePagination } from '@/hooks/usePagination';
import { getErrorMessage } from '@/lib/apiError';
import { formatDateTime } from '@/lib/date';
import { cn } from '@/lib/cn';

type Filter = 'all' | 'unread';

export function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { page, limit, handlePageChange, setPage } = usePagination();
  const [filter, setFilter] = useState<Filter>('all');

  const listQuery = useQuery({
    queryKey: ['notifications', 'page', { page, limit, filter }],
    queryFn: () =>
      listNotifications({
        page,
        limit,
        unread: filter === 'unread' ? true : undefined,
      }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  const unreadQuery = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: getUnreadCount,
    refetchInterval: 60_000,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
  };

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: invalidate,
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const markAllMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      toast.success('Notificaciones marcadas como leídas');
      invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const notifications = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;
  const unreadCount = unreadQuery.data ?? 0;

  const openNotification = (id: string, read: boolean, complaintId: string | null) => {
    if (!read) markReadMutation.mutate(id);
    if (complaintId) navigate(`/complaints/${complaintId}`);
  };

  return (
    <div>
      <PageHeader
        title="Notificaciones"
        description="Avisos de tu cuenta sobre quejas asignadas, respuestas y cambios."
        actions={
          <>
            <UpdatedAgo timestamp={listQuery.dataUpdatedAt} className="hidden sm:inline" />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => markAllMutation.mutate()}
              isLoading={markAllMutation.isPending}
              disabled={unreadCount === 0}
              leftIcon={<CheckCheck size={15} aria-hidden="true" />}
            >
              Marcar todas como leídas
            </Button>
          </>
        }
      />

      <Tabs
        ariaLabel="Filtrar notificaciones"
        active={filter}
        onChange={(value) => {
          setFilter(value as Filter);
          setPage(1);
        }}
        tabs={[
          { id: 'all', label: 'Todas' },
          { id: 'unread', label: 'No leídas', count: unreadCount },
        ]}
      />

      {listQuery.isLoading ? (
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-card">
          <ListSkeleton rows={4} />
        </div>
      ) : listQuery.isError ? (
        <ErrorState
          title="No se pudieron cargar las notificaciones"
          message="Revisa tu conexión e inténtalo de nuevo."
          onRetry={() => void listQuery.refetch()}
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={
            filter === 'unread'
              ? 'No tienes notificaciones sin leer'
              : 'No tienes notificaciones'
          }
          description={
            filter === 'unread'
              ? 'Estás al día. Cambia a "Todas" para revisar el historial.'
              : 'Cuando ocurra actividad relacionada con tu cuenta, aparecerá aquí.'
          }
        />
      ) : (
        <>
          <Card className="overflow-hidden">
            <ul className="divide-y divide-border">
              {notifications.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() =>
                      openNotification(item.id, item.read, item.complaintId)
                    }
                    className={cn(
                      'flex w-full items-start gap-3 px-4 py-4 text-left transition-colors hover:bg-surface-container-low/60',
                      'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring motion-reduce:transition-none sm:px-6',
                      !item.read && 'bg-primary-soft/30',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-1.5 size-2.5 shrink-0 rounded-full',
                        item.read
                          ? 'border border-outline-variant bg-card'
                          : 'bg-primary ring-2 ring-ring-halo',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          'block break-words text-sm text-foreground',
                          item.read ? 'font-normal' : 'font-semibold',
                        )}
                      >
                        {item.message}
                      </span>
                      <span className="mt-1 block font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                        {formatDateTime(item.createdAt)}
                        {!item.read && (
                          <span className="sr-only"> · No leída</span>
                        )}
                      </span>
                    </span>
                    {item.complaintId && (
                      <ChevronRight
                        size={18}
                        aria-hidden="true"
                        className="mt-0.5 shrink-0 text-muted-foreground"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          {meta && meta.total > 0 && (
            <Pagination
              page={page}
              totalPages={meta.totalPages}
              total={meta.total}
              onPageChange={handlePageChange}
              summary={`Mostrando ${(page - 1) * limit + 1}–${Math.min(page * limit, meta.total)} de ${meta.total} notificaciones`}
            />
          )}
        </>
      )}
    </div>
  );
}
