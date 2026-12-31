import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('api/notifications.ts expone listar, marcar leída y marcar todas', () => {
  const src = read('api/notifications.ts');
  for (const token of [
    "apiClient.get<ApiResponse<NotificationItem[]>>('/notifications'",
    '/notifications/${id}/read',
    "apiClient.patch<ApiResponse<unknown>>('/notifications/read-all')",
    'unwrapNotification',
    'silentError: true',
  ]) {
    assert.ok(src.includes(token), `api/notifications.ts debe contener ${token}`);
  }
  assert.match(src, /apiClient\.patch[\s\S]*\/notifications\/\$\{id\}\/read/);
});

test('NotificationBell: badge accesible, panel, marcar todas y polling de respaldo', () => {
  const src = read('components/layout/NotificationBell.tsx');
  for (const token of [
    "queryKey: ['notifications']",
    'refetchInterval: 60_000',
    'notificaciones sin leer',
    'Marcar todas como leídas',
    'formatDate',
    'markNotificationRead',
    'markAllNotificationsRead',
    'No tienes notificaciones',
    'aria-expanded',
    "type=\"button\"",
  ]) {
    assert.ok(src.includes(token), `NotificationBell.tsx debe contener ${token}`);
  }
});

test('Header integra campana, indicador sin conexión aria-live y estado realtime', () => {
  const src = read('components/layout/Header.tsx');
  for (const token of [
    'NotificationBell',
    'useRealtimeStatus',
    'Sin conexión en vivo',
    'aria-live="polite"',
  ]) {
    assert.ok(src.includes(token), `Header.tsx debe contener ${token}`);
  }
});

test('realtime.ts renueva token en connect_error de auth y expone estado', () => {
  const src = read('api/realtime.ts');
  for (const token of [
    "socket.on('connect_error'",
    'isAuthSocketError',
    'canAttemptAuthRefresh',
    'refreshAccessToken',
    'socket.connect()',
    'lastAuthRefreshAt = null',
    'subscribeRealtimeStatus',
    'getRealtimeConnected',
  ]) {
    assert.ok(src.includes(token), `realtime.ts debe contener ${token}`);
  }
});
