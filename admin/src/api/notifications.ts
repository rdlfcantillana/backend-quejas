import apiClient from '@/api/client';
import type { ApiResponse, NotificationItem, PaginatedMeta } from '@/types';

export interface ListNotificationsParams {
  page?: number;
  limit?: number;
  unread?: boolean;
}

export interface NotificationListResult {
  data: NotificationItem[];
  meta: PaginatedMeta;
}

export interface MarkAllNotificationsReadResult {
  updated: number;
}

type NotificationPayload = NotificationItem | { data?: NotificationItem };

/**
 * El backend devuelve `{ success, message, data: item }` y en algunos caminos
 * envuelve el item otra vez como `{ data: item }`. Acepta ambos formatos.
 */
function unwrapNotification(payload: unknown): NotificationItem {
  const candidate =
    payload && typeof payload === 'object'
      ? (payload as { data?: unknown; id?: unknown; message?: unknown; read?: unknown; createdAt?: unknown })
      : null;

  if (candidate && candidate.data && typeof candidate.data === 'object') {
    return candidate.data as NotificationItem;
  }

  if (
    candidate &&
    typeof candidate.id === 'string' &&
    typeof candidate.message === 'string' &&
    typeof candidate.read === 'boolean'
  ) {
    return candidate as NotificationItem;
  }

  throw new Error('Respuesta de notificación inválida');
}

function unwrapNotificationList(payload: unknown): NotificationItem[] {
  if (Array.isArray(payload)) return payload as NotificationItem[];
  if (payload && typeof payload === 'object') {
    const nested = (payload as { data?: unknown }).data;
    if (Array.isArray(nested)) return nested as NotificationItem[];
  }
  return [];
}

export async function listNotifications(
  params: ListNotificationsParams = {},
): Promise<NotificationListResult> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 10;
  const query: { page: number; limit: number; unread?: boolean } = { page, limit };
  if (params.unread) query.unread = true;
  const res = await apiClient.get<ApiResponse<NotificationItem[]>>('/notifications', {
    params: query,
    silentError: true,
  });

  return {
    data: unwrapNotificationList(res.data.data),
    meta: res.data.meta ?? { page, limit, total: 0, totalPages: 0 },
  };
}

export async function getUnreadCount(): Promise<number> {
  const res = await apiClient.get<ApiResponse<{ count?: unknown } | number>>(
    '/notifications/unread-count',
    { silentError: true },
  );
  const raw = res.data.data;
  const nested =
    raw && typeof raw === 'object' && 'data' in raw
      ? (raw as { data?: unknown }).data
      : raw;
  if (typeof nested === 'number' && Number.isFinite(nested)) {
    return Math.max(0, nested);
  }
  if (nested && typeof nested === 'object') {
    const count = (nested as { count?: unknown }).count;
    if (typeof count === 'number' && Number.isFinite(count)) {
      return Math.max(0, count);
    }
  }
  return 0;
}

export async function markNotificationRead(id: string): Promise<NotificationItem> {
  const res = await apiClient.patch<ApiResponse<NotificationPayload>>(
    `/notifications/${id}/read`,
  );
  return unwrapNotification(res.data.data);
}

export async function markAllNotificationsRead(): Promise<MarkAllNotificationsReadResult> {
  const res = await apiClient.patch<ApiResponse<unknown>>('/notifications/read-all');
  const raw = res.data.data;
  const nested =
    raw && typeof raw === 'object' && 'data' in raw
      ? (raw as { data?: unknown }).data
      : raw;

  if (typeof nested === 'number') return { updated: nested };
  if (nested && typeof nested === 'object') {
    const updated = (nested as { updated?: unknown }).updated;
    return { updated: typeof updated === 'number' ? updated : 0 };
  }
  return { updated: 0 };
}
