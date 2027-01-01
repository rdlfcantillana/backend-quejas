import test from 'node:test';
import assert from 'node:assert/strict';
import { eventToQueryKeys, REALTIME_EVENTS } from '../src/api/realtimeEvents.ts';
import {
  canAttemptAuthRefresh,
  isAuthSocketError,
  offlineIndicatorDelayMs,
  resolveRealtimeConnected,
  SOCKET_AUTH_REFRESH_MIN_INTERVAL_MS,
} from '../src/lib/realtime.ts';

const COMPLAINT_KEYS = [['complaints'], ['complaint'], ['analytics']];

test('complaint.created invalida complaints, detalle/historial y analytics', () => {
  assert.deepEqual(eventToQueryKeys('complaint.created'), COMPLAINT_KEYS);
});

test('complaint.updated, response.created y message.created invalidan quejas y analytics', () => {
  assert.deepEqual(eventToQueryKeys('complaint.updated'), COMPLAINT_KEYS);
  assert.deepEqual(eventToQueryKeys('complaint.response.created'), COMPLAINT_KEYS);
  assert.deepEqual(eventToQueryKeys('complaint.message.created'), COMPLAINT_KEYS);
});

test('complaint-type.changed invalida tipos y quejas', () => {
  assert.deepEqual(eventToQueryKeys('complaint-type.changed'), [
    ['complaint-types'],
    ['complaints'],
  ]);
});

test('notification.created invalida la campana y el contador de no leídas', () => {
  assert.deepEqual(eventToQueryKeys('notification.created'), [
    ['notifications'],
    ['notifications-unread'],
  ]);
});

test('evento desconocido devuelve lista vacía', () => {
  assert.deepEqual(eventToQueryKeys('otro.evento'), []);
});

test('el catálogo cubre los seis eventos del contrato', () => {
  assert.deepEqual([...REALTIME_EVENTS], [
    'complaint.created',
    'complaint.updated',
    'complaint.response.created',
    'complaint.message.created',
    'complaint-type.changed',
    'notification.created',
  ]);
});

test('isAuthSocketError reconoce rechazos por token', () => {
  for (const message of [
    'UNAUTHORIZED',
    'unauthorized',
    'No autorizado',
    'Token inválido o expirado',
    'token expired',
    'JWT invalid',
    'sesión expirada',
  ]) {
    assert.equal(isAuthSocketError(message), true, message);
  }
});

test('isAuthSocketError ignora errores de red o mensajes desconocidos', () => {
  for (const message of [
    undefined,
    null,
    '',
    '   ',
    'Network Error',
    'websocket error',
    'xhr poll error',
    'timeout',
  ]) {
    assert.equal(isAuthSocketError(message), false, String(message));
  }
});

test('throttle de refresh de socket permite uno cada 15 s', () => {
  assert.equal(SOCKET_AUTH_REFRESH_MIN_INTERVAL_MS, 15_000);
  assert.equal(canAttemptAuthRefresh(1_000, null), true);
  assert.equal(canAttemptAuthRefresh(1_000, 1_000), false);
  assert.equal(canAttemptAuthRefresh(15_999, 1_000), false);
  assert.equal(canAttemptAuthRefresh(16_000, 1_000), true);
  assert.equal(canAttemptAuthRefresh(16_000, 1_000, 5_000), true);
});

test('reset tras conexión exitosa vuelve a permitir refresh inmediato', () => {
  let lastAttemptAt: number | null = 1_000;
  assert.equal(canAttemptAuthRefresh(2_000, lastAttemptAt), false);
  lastAttemptAt = null; // socket.on('connect')
  assert.equal(canAttemptAuthRefresh(2_000, lastAttemptAt), true);
});

test('resolveRealtimeConnected exige socket conectado y navegador online', () => {
  assert.equal(resolveRealtimeConnected(true, true), true);
  assert.equal(resolveRealtimeConnected(true, false), false);
  assert.equal(resolveRealtimeConnected(false, true), false);
  assert.equal(resolveRealtimeConnected(false, false), false);
});

test('offlineIndicatorDelayMs es inmediato sin red y conserva el retardo con red', () => {
  assert.equal(offlineIndicatorDelayMs(true, 3_000), 3_000);
  assert.equal(offlineIndicatorDelayMs(false, 3_000), 0);
});
