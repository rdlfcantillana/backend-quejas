import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  allowedStatusTransitions,
  canUnassign,
  buildComplaintsQuery,
} from '../src/lib/complaints.ts';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('allowedStatusTransitions: SE asignado avanza un paso; sin asignar no puede', () => {
  assert.deepEqual(allowedStatusTransitions('PENDIENTE', 'SE', true), ['EN_PROCESO']);
  assert.deepEqual(allowedStatusTransitions('EN_PROCESO', 'SE', true), ['REALIZADO']);
  assert.deepEqual(allowedStatusTransitions('PENDIENTE', 'SE', false), []);
});

test('allowedStatusTransitions: ADMIN y SUPPORT no pueden cambiar el estado', () => {
  for (const status of ['PENDIENTE', 'EN_PROCESO', 'REALIZADO', 'ANULADA'] as const) {
    assert.deepEqual(allowedStatusTransitions(status, 'ADMIN', false), []);
    assert.deepEqual(allowedStatusTransitions(status, 'SUPPORT', false), []);
    assert.deepEqual(allowedStatusTransitions(status, 'ADMIN', true), []);
    assert.deepEqual(allowedStatusTransitions(status, null, false), []);
  }
});

test('allowedStatusTransitions: SE asignado en REALIZADO o ANULADA no transiciona', () => {
  assert.deepEqual(allowedStatusTransitions('REALIZADO', 'SE', true), []);
  assert.deepEqual(allowedStatusTransitions('ANULADA', 'SE', true), []);
});

test('canUnassign solo permite PENDIENTE y EN_PROCESO', () => {
  assert.equal(canUnassign('REALIZADO'), false);
  assert.equal(canUnassign('ANULADA'), false);
});

test('buildComplaintsQuery omite vacíos y recorta q', () => {
  assert.equal(
    buildComplaintsQuery({ page: 2, limit: 20, status: 'PENDIENTE', q: '  luz ' }),
    '?page=2&limit=20&status=PENDIENTE&q=luz',
  );
});

test('theme store persiste en ql-theme', () => {
  assert.match(read('stores/theme.store.ts'), /'ql-theme'/);
});

test('ProtectedRoute aplica el gate de mustChangePassword en /profile', () => {
  const src = read('components/layout/ProtectedRoute.tsx');
  assert.match(src, /mustChangePassword/);
  assert.match(src, /'\/profile'/);
});

test('App declara router, rutas lazy y rutas por rol', () => {
  const src = read('App.tsx');
  for (const token of ['BrowserRouter', 'lazy(', "'/my-complaints'", "'/complaint-types'", "'/users'"]) {
    assert.ok(src.includes(token), `App.tsx debe contener ${token}`);
  }
});
