import test from 'node:test';
import assert from 'node:assert/strict';
import { eventToQueryKeys, REALTIME_EVENTS } from '../src/api/realtimeEvents.ts';

test('complaint.created invalida la familia complaints', () => {
  assert.deepEqual(eventToQueryKeys('complaint.created'), [['complaints']]);
});

test('complaint.updated y complaint.response.created invalidan complaints', () => {
  assert.deepEqual(eventToQueryKeys('complaint.updated'), [['complaints']]);
  assert.deepEqual(eventToQueryKeys('complaint.response.created'), [['complaints']]);
});

test('complaint-type.changed invalida tipos y quejas', () => {
  assert.deepEqual(eventToQueryKeys('complaint-type.changed'), [
    ['complaint-types'],
    ['complaints'],
  ]);
});

test('notification.created no invalida queries del admin', () => {
  assert.deepEqual(eventToQueryKeys('notification.created'), []);
});

test('evento desconocido devuelve lista vacía', () => {
  assert.deepEqual(eventToQueryKeys('otro.evento'), []);
});

test('el catálogo cubre los cinco eventos del contrato', () => {
  assert.deepEqual([...REALTIME_EVENTS], [
    'complaint.created',
    'complaint.updated',
    'complaint.response.created',
    'complaint-type.changed',
    'notification.created',
  ]);
});
