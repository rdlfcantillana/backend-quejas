import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationListResult,
} from '@/api/notifications';
import { Button } from '@/components/ui/Button';
import { getErrorMessage } from '@/lib/apiError';
import { formatDate } from '@/lib/date';
import { cn } from '@/lib/cn';

const MAX_VISIBLE_NOTIFICATIONS = 10;

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => listNotifications({ page: 1, limit: 50 }),
    refetchInterval: 60_000,
  });

  const unreadQuery = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: getUnreadCount,
    refetchInterval: 60_000,
  });

  const notifications = notificationsQuery.data?.data ?? [];
  const visibleNotifications = notifications.slice(0, MAX_VISIBLE_NOTIFICATIONS);
  const unreadCount = unreadQuery.data ?? 0;

  const invalidateUnread = () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: (updated) => {
      queryClient.setQueryData<NotificationListResult>(['notifications'], (current) => {
        if (!current) return current;
        return {
          ...current,
          data: current.data.map((item) =>
            item.id === updated.id ? { ...item, ...updated } : item,
          ),
        };
      });
      invalidateUnread();
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      queryClient.setQueryData<NotificationListResult>(['notifications'], (current) => {
        if (!current) return current;
        return {
          ...current,
          data: current.data.map((item) => ({ ...item, read: true })),
        };
      });
      invalidateUnread();
      toast.success('Notificaciones marcadas como leídas');
    },
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const label =
    unreadCount > 0
      ? `${unreadCount} notificaciones sin leer`
      : 'Notificaciones';

  return (
    <div className="relative" ref={containerRef}>
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen((value) => !value)}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={label}
        className="relative"
      >
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] font-bold leading-4 text-destructive-foreground"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Notificaciones"
          className="fixed inset-x-3 top-16 z-50 flex max-h-[calc(100dvh-5rem)] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-overlay sm:absolute sm:inset-x-auto sm:left-auto sm:right-0 sm:top-[calc(100%+0.5rem)] sm:w-96 sm:max-h-none"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3.5 py-3">
            <p className="text-sm font-semibold text-foreground">Notificaciones</p>
            {unreadCount > 0 && (
              <span className="text-xs font-semibold text-primary">
                {unreadCount} sin leer
              </span>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto sm:max-h-80 sm:flex-none">
            {notificationsQuery.isLoading && (
              <div className="space-y-2 p-3.5" aria-label="Cargando notificaciones">
                <div className="skeleton h-4 w-3/4 rounded" aria-hidden="true" />
                <div className="skeleton h-4 w-1/2 rounded" aria-hidden="true" />
                <div className="skeleton h-4 w-2/3 rounded" aria-hidden="true" />
                <span className="sr-only">Cargando notificaciones…</span>
              </div>
            )}

            {notificationsQuery.isError && (
              <div className="space-y-2 p-3.5">
                <p className="text-sm text-destructive">
                  {getErrorMessage(notificationsQuery.error) ||
                    'No se pudieron cargar las notificaciones'}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void notificationsQuery.refetch()}
                >
                  Reintentar
                </Button>
              </div>
            )}

            {!notificationsQuery.isLoading &&
              !notificationsQuery.isError &&
              visibleNotifications.length === 0 && (
                <p className="p-4 text-sm text-muted-foreground">No tienes notificaciones</p>
              )}

            {!notificationsQuery.isLoading &&
              !notificationsQuery.isError &&
              visibleNotifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.read) markReadMutation.mutate(item.id);
                    if (item.complaintId) {
                      setOpen(false);
                      navigate(`/complaints/${item.complaintId}`);
                    }
                  }}
                  className={cn(
                    'flex w-full items-start gap-2.5 border-b border-border px-3.5 py-3 text-left transition-colors last:border-b-0',
                    'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring motion-reduce:transition-none',
                    item.read && !item.complaintId ? 'cursor-default' : 'hover:bg-muted',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'mt-1.5 size-2 shrink-0 rounded-full',
                      item.read ? 'bg-transparent' : 'bg-primary',
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        'block text-sm text-foreground',
                        item.read ? 'font-normal' : 'font-semibold',
                      )}
                    >
                      {item.message}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {formatDate(item.createdAt)}
                    </span>
                    {!item.read && <span className="sr-only">Sin leer</span>}
                  </span>
                </button>
              ))}
          </div>

          <div className="shrink-0 space-y-1 border-t border-border p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              disabled={unreadCount === 0 || markAllMutation.isPending}
              isLoading={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              Marcar todas como leídas
            </Button>
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-md px-3.5 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:min-h-9"
            >
              Ver todas
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
