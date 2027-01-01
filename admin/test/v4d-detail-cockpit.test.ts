import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  assignedAtFromHistory,
  formatOpenWorkload,
  openWorkload,
  statusEnteredAt,
} from '../src/lib/complaints.ts';
import { formatElapsedSince } from '../src/lib/date.ts';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('openWorkload suma pendientes y en proceso para la carga abierta', () => {
  assert.equal(openWorkload({ PENDIENTE: 2, EN_PROCESO: 1, REALIZADO: 5 }), 3);
  assert.equal(openWorkload({ PENDIENTE: 0, EN_PROCESO: 0 }), 0);
  assert.equal(openWorkload({}), 0);
});

test('formatOpenWorkload concuerda singular y plural', () => {
  assert.equal(formatOpenWorkload(0), '0 abiertas');
  assert.equal(formatOpenWorkload(1), '1 abierta');
  assert.equal(formatOpenWorkload(3), '3 abiertas');
  assert.equal(formatOpenWorkload(Number.NaN), '0 abiertas');
});

test('statusEnteredAt toma la última entrada hacia el estado indicado', () => {
  const history = [
    { action: 'complaint.status', details: { from: 'PENDIENTE', to: 'EN_PROCESO' }, createdAt: '2026-01-01T10:00:00.000Z' },
    { action: 'complaint.status', details: { from: 'EN_PROCESO', to: 'REALIZADO' }, createdAt: '2026-01-01T12:00:00.000Z' },
    { action: 'complaint.reopen', details: { from: 'REALIZADO', to: 'EN_PROCESO' }, createdAt: '2026-01-02T09:00:00.000Z' },
  ];
  assert.equal(statusEnteredAt(history, 'EN_PROCESO'), '2026-01-02T09:00:00.000Z');
  assert.equal(statusEnteredAt(history, 'REALIZADO'), '2026-01-01T12:00:00.000Z');
  assert.equal(statusEnteredAt(history, 'PENDIENTE'), null);
});

test('statusEnteredAt ignora entradas sin details o sin to y tolera historial vacío', () => {
  assert.equal(statusEnteredAt(null, 'EN_PROCESO'), null);
  assert.equal(statusEnteredAt([], 'EN_PROCESO'), null);
  assert.equal(
    statusEnteredAt(
      [
        { action: 'complaint.status', details: null, createdAt: '2026-01-01T00:00:00.000Z' },
        { action: 'complaint.assign', details: { to: 'EN_PROCESO' }, createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      'EN_PROCESO',
    ),
    null,
  );
});

test('statusEnteredAt usa la entrada más reciente aunque el historial no venga ordenado', () => {
  const history = [
    { action: 'complaint.reopen', details: { to: 'EN_PROCESO' }, createdAt: '2026-01-02T09:00:00.000Z' },
    { action: 'complaint.status', details: { to: 'EN_PROCESO' }, createdAt: '2026-01-01T10:00:00.000Z' },
  ];
  assert.equal(statusEnteredAt(history, 'EN_PROCESO'), '2026-01-02T09:00:00.000Z');
});

test('assignedAtFromHistory devuelve la asignación vigente del agente actual', () => {
  const history = [
    { action: 'complaint.assign', details: { assignedToId: 'a1' }, createdAt: '2026-01-01T10:00:00.000Z' },
    { action: 'complaint.unassign', details: { assignedToId: 'a1' }, createdAt: '2026-01-01T11:00:00.000Z' },
    { action: 'complaint.assign', details: { assignedToId: 'a2' }, createdAt: '2026-01-01T11:30:00.000Z' },
    { action: 'complaint.assign', details: { assignedToId: 'a1' }, createdAt: '2026-01-01T12:00:00.000Z' },
  ];
  assert.equal(assignedAtFromHistory(history, 'a1'), '2026-01-01T12:00:00.000Z');
  assert.equal(assignedAtFromHistory(history, 'a2'), '2026-01-01T11:30:00.000Z');
  assert.equal(assignedAtFromHistory(history, 'a3'), null);
});

test('assignedAtFromHistory devuelve null si hubo desasignación posterior', () => {
  const history = [
    { action: 'complaint.assign', details: { assignedToId: 'a1' }, createdAt: '2026-01-01T10:00:00.000Z' },
    { action: 'complaint.unassign', details: { assignedToId: 'a1' }, createdAt: '2026-01-01T11:00:00.000Z' },
  ];
  assert.equal(assignedAtFromHistory(history, 'a1'), null);
  assert.equal(assignedAtFromHistory([], 'a1'), null);
  assert.equal(assignedAtFromHistory(history, null), null);
});

test('assignedAtFromHistory ordena por fecha antes de decidir la asignación vigente', () => {
  const history = [
    { action: 'complaint.unassign', details: { assignedToId: 'a1' }, createdAt: '2026-01-02T10:00:00.000Z' },
    { action: 'complaint.assign', details: { assignedToId: 'a1' }, createdAt: '2026-01-01T10:00:00.000Z' },
  ];
  assert.equal(assignedAtFromHistory(history, 'a1'), null);
});

test('formatElapsedSince describe el tiempo transcurrido en unidades legibles', () => {
  const now = Date.parse('2026-01-02T12:00:00.000Z');
  assert.equal(formatElapsedSince('2026-01-02T11:59:45.000Z', now), 'hace menos de 1 min');
  assert.equal(formatElapsedSince('2026-01-02T11:35:00.000Z', now), 'hace 25 min');
  assert.equal(formatElapsedSince('2026-01-02T09:00:00.000Z', now), 'hace 3 h');
  assert.equal(formatElapsedSince('2026-01-01T11:00:00.000Z', now), 'hace 1 día');
  assert.equal(formatElapsedSince('2025-12-30T11:00:00.000Z', now), 'hace 3 días');
  assert.equal(formatElapsedSince(null, now), '');
  assert.equal(formatElapsedSince('no-es-fecha', now), '');
});

test('StatusPipeline: pasos, estado actual visible, SLA y acciones por rol', () => {
  const src = read('components/complaints/StatusPipeline.tsx');
  for (const token of [
    'aria-labelledby="complaint-status-heading"',
    'aria-label="Progreso de la queja"',
    "aria-current={isCurrent ? 'step' : undefined}",
    'ring-ring-halo',
    'Actual',
    'role="status"',
    'aria-live="polite"',
    'Estado actual:',
    'TriangleAlert',
    'Creada ${formatDate(createdAt)}',
    'Inicio ${formatDate(startedAt)}',
    'Resuelta ${formatDate(resolvedAt)}',
    'transitionLabel(linearNext)',
    'role="alert"',
    'Solo el agente SE asignado puede cambiar el estado de esta queja.',
    'Asigna primero la queja a un agente SE para que pueda atenderla.',
    'La queja ya está finalizada.',
  ]) {
    assert.ok(src.includes(token), `StatusPipeline.tsx debe contener ${token}`);
  }
  assert.ok(!src.includes('#'), 'sin hex en StatusPipeline');
  assert.ok(!src.includes('Cambiar estado'), 'sin select de estado para ADMIN');
  assert.ok(!src.includes('Select'), 'StatusPipeline ya no usa Select');
});

test('AssignmentPanel: identidad, carga, asignación y estados de error', () => {
  const src = read('components/complaints/AssignmentPanel.tsx');
  for (const token of [
    'aria-labelledby="complaint-assignment-heading"',
    'aria-live="polite"',
    'initials(fullName(assignedTo))',
    'Carga: {formatOpenWorkload(assignedOpenCount)}',
    'Asignada {formatElapsedSince(assignedAt)}',
    'Sin asignar',
    'En cola de soporte',
    'Solo soporte o administración puede reasignar esta queja.',
    "{assignedTo ? 'Reasignar' : 'Asignar'}",
    'Desasignar',
    'Asignar al de menor carga',
    'disabled={isFinalized}',
    'Calculando carga…',
    'No se pudo calcular la carga de los agentes.',
    'Reintentar',
    'No hay agentes SE activos.',
    'Ya está asignada al agente de menor carga.',
    'La queja está finalizada; no se puede reasignar.',
    'role="alert"',
  ]) {
    assert.ok(src.includes(token), `AssignmentPanel.tsx debe contener ${token}`);
  }
  assert.ok(!src.includes('#'), 'sin hex en AssignmentPanel');
});

test('ComplaintDetailPage: cockpit y orden del contenido', () => {
  const src = read('pages/complaints/ComplaintDetailPage.tsx');
  const order = ['<StatusPipeline', '<AssignmentPanel', 'Descripción', 'Respuestas', 'Mensajes del ciudadano', 'Calificación', 'Historial'];
  let last = -1;
  for (const marker of order) {
    const index = src.indexOf(marker);
    assert.ok(index > last, `${marker} debe aparecer en orden en el detalle`);
    last = index;
  }
  for (const token of [
    'assignedAtFromHistory',
    "statusEnteredAt(history, 'EN_PROCESO')",
    "statusEnteredAt(history, 'REALIZADO')",
    'openWorkload(leastLoaded.counts)',
    'handleTransition',
  ]) {
    assert.ok(src.includes(token), `ComplaintDetailPage.tsx debe contener ${token}`);
  }
});
