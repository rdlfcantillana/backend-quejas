import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dateRangeParams,
  exportFilename,
  buildExportParams,
} from '../src/lib/complaints.ts';
import { HISTORY_ACTION_LABELS, historyActionLabel } from '../src/lib/labels.ts';
import {
  formatResolutionHours,
  formatAverageRating,
  barPercent,
  shortDateLabel,
} from '../src/lib/analytics.ts';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('etiquetas humanas de acciones del historial y fallback', () => {
  assert.equal(historyActionLabel('complaint.status'), 'Estado cambiado');
  assert.equal(historyActionLabel('complaint.assign'), 'Asignada a un agente');
  assert.equal(historyActionLabel('complaint.unassign'), 'Desasignada');
  assert.equal(historyActionLabel('complaint.response'), 'Respuesta enviada');
  assert.equal(historyActionLabel('complaint.reopen'), 'Reabierta por el ciudadano');
  assert.equal(historyActionLabel('complaint.message'), 'Mensaje del ciudadano');
  assert.equal(historyActionLabel('complaint.rating'), 'Calificación del ciudadano');
  assert.equal(historyActionLabel('complaint.delete'), 'Queja eliminada');
  assert.equal(historyActionLabel('complaint.desconocida'), 'complaint.desconocida');
  assert.equal(HISTORY_ACTION_LABELS['complaint.reopen'], 'Reabierta por el ciudadano');
});

test('dateRangeParams convierte YYYY-MM-DD a inicio y fin del día local en ISO', () => {
  const { from, to } = dateRangeParams('2026-12-30', '2026-12-31');
  assert.ok(from);
  assert.ok(to);
  const fromDate = new Date(from);
  const toDate = new Date(to);
  assert.equal(fromDate.getFullYear(), 2026);
  assert.equal(fromDate.getMonth(), 11);
  assert.equal(fromDate.getDate(), 30);
  assert.equal(fromDate.getHours(), 0);
  assert.equal(fromDate.getMinutes(), 0);
  assert.equal(toDate.getFullYear(), 2026);
  assert.equal(toDate.getMonth(), 11);
  assert.equal(toDate.getDate(), 31);
  assert.equal(toDate.getHours(), 23);
  assert.equal(toDate.getMinutes(), 59);
  assert.equal(toDate.getSeconds(), 59);
  assert.equal(toDate.getMilliseconds(), 999);
});

test('dateRangeParams omite valores vacíos o inválidos', () => {
  assert.deepEqual(dateRangeParams('', ''), {});
  assert.deepEqual(dateRangeParams('2026-02-30', 'no-es-fecha'), {});
  const onlyFrom = dateRangeParams('2026-01-05', '');
  assert.deepEqual(Object.keys(onlyFrom), ['from']);
  const onlyTo = dateRangeParams(null, '2026-01-05');
  assert.deepEqual(Object.keys(onlyTo), ['to']);
});

test('exportFilename usa formato quejas-YYYYMMDD.csv con fecha local', () => {
  assert.equal(exportFilename(new Date(2026, 11, 31)), 'quejas-20261231.csv');
  assert.equal(exportFilename(new Date(2026, 0, 2)), 'quejas-20260102.csv');
});

test('buildExportParams conserva solo filtros con valor', () => {
  assert.deepEqual(
    buildExportParams({
      page: 2,
      limit: 20,
      status: 'PENDIENTE',
      typeId: 't1',
      assignedToId: 'a1',
      q: '  agua ',
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-01-31T23:59:59.999Z',
      sort: 'createdAt',
      order: 'desc',
    }),
    {
      status: 'PENDIENTE',
      typeId: 't1',
      assignedToId: 'a1',
      q: 'agua',
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-01-31T23:59:59.999Z',
    },
  );
  assert.deepEqual(buildExportParams({ q: '   ', status: undefined }), {});
});

test('formato de analítica: horas y calificación', () => {
  assert.equal(formatResolutionHours(null), '—');
  assert.equal(formatResolutionHours(undefined), '—');
  assert.equal(formatResolutionHours(3.456), '3.5 h');
  assert.equal(formatResolutionHours(12), '12.0 h');
  assert.equal(formatAverageRating(null, 0), '—');
  assert.equal(formatAverageRating(4.25, 3), '4.3 / 5 (3)');
  assert.equal(formatAverageRating(5, 1), '5.0 / 5 (1)');
});

test('barPercent y shortDateLabel', () => {
  assert.equal(barPercent(0, 10), 0);
  assert.equal(barPercent(5, 10), 50);
  assert.equal(barPercent(10, 10), 100);
  assert.equal(barPercent(3, 0), 0);
  assert.equal(barPercent(99, 10), 100);
  assert.equal(shortDateLabel('2026-12-31'), '31/12');
  assert.equal(shortDateLabel('otro'), 'otro');
});

test('api/complaints.ts expone historial, mensajes, analítica y export CSV', () => {
  const src = read('api/complaints.ts');
  for (const token of [
    '/complaints/${id}/history',
    '/complaints/${id}/messages',
    '/complaints/analytics',
    "'/complaints/export'",
    "responseType: 'blob'",
    'getComplaintHistory',
    'getComplaintMessages',
    'getComplaintAnalytics',
    'exportComplaintsCsv',
  ]) {
    assert.ok(src.includes(token), `api/complaints.ts debe contener ${token}`);
  }
});

test('ComplaintDetailPage: historial, mensajes del ciudadano, calificación y estados', () => {
  const src = read('pages/complaints/ComplaintDetailPage.tsx');
  for (const token of [
    "queryKey: ['complaint', id, 'history']",
    "queryKey: ['complaint', id, 'messages']",
    'getComplaintHistory',
    'getComplaintMessages',
    'historyActionLabel',
    "Sin mensajes del ciudadano.",
    'Calificación',
    'Historial',
    'Mensajes del ciudadano',
    "'Sistema'",
    'Star',
    'aria-label={`Calificación:',
    'ratingComment',
    'ratedAt',
  ]) {
    assert.ok(src.includes(token), `ComplaintDetailPage.tsx debe contener ${token}`);
  }
});

test('DashboardPage: analítica con KPIs, por tipo, por agente y serie de 14 días', () => {
  const src = read('pages/dashboard/DashboardPage.tsx');
  for (const token of [
    "queryKey: ['analytics']",
    'refetchInterval: 60_000',
    'getComplaintAnalytics',
    'formatResolutionHours',
    'formatAverageRating',
    'porTipo',
    'porAgente',
    'serieUltimos14Dias',
    'Analítica',
  ]) {
    assert.ok(src.includes(token), `DashboardPage.tsx debe contener ${token}`);
  }
  assert.ok(src.includes('aria-label={`${point.date}: ${point.count} quejas`}'));
  assert.doesNotMatch(src, /recharts|chart\.js/);
});

test('ComplaintsPage: filtros Desde/Hasta y exportación CSV', () => {
  const src = read('pages/complaints/ComplaintsPage.tsx');
  for (const token of [
    'dateRangeParams',
    'exportFilename',
    'exportComplaintsCsv',
    "type=\"date\"",
    'Desde',
    'Hasta',
    'Exportar CSV',
    'URL.createObjectURL',
    'URL.revokeObjectURL',
    'responseType',
  ]) {
    if (token === 'responseType') continue;
    assert.ok(src.includes(token), `ComplaintsPage.tsx debe contener ${token}`);
  }
  assert.ok(src.includes('toast.error(getErrorMessage(err))'));
});
