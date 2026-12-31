import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canRespond, transitionLabel } from '../src/lib/complaints.ts';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('canRespond: SE asignado y ADMIN pueden responder; SE no asignado no', () => {
  assert.equal(canRespond('PENDIENTE', 'SE', true), true);
  assert.equal(canRespond('PENDIENTE', 'SE', false), false);
  assert.equal(canRespond('REALIZADO', 'ADMIN', false), true);
});

test('ComplaintDetailPage expone detalle, respuestas, enlace OSM y acciones SE', () => {
  const src = read('pages/complaints/ComplaintDetailPage.tsx');
  for (const token of [
    'openstreetmap.org',
    'rel="noopener noreferrer"',
    'refetchInterval: 60_000',
    "'Aún no hay respuestas para esta queja.'",
    "'Enviar respuesta'",
    'StatusPipeline',
    'AssignmentPanel',
  ]) {
    assert.ok(src.includes(token), `ComplaintDetailPage.tsx debe contener ${token}`);
  }
  const pipeline = read('components/complaints/StatusPipeline.tsx');
  for (const token of [
    'transitionLabel',
    'aria-label="Cambiar estado a…"',
    "aria-current={isCurrent ? 'step' : undefined}",
    'Actual',
  ]) {
    assert.ok(pipeline.includes(token), `StatusPipeline.tsx debe contener ${token}`);
  }
});

test('transitionLabel: acciones primarias de estado', () => {
  assert.equal(transitionLabel('EN_PROCESO'), 'Iniciar atención');
  assert.equal(transitionLabel('REALIZADO'), 'Marcar como realizada');
  assert.equal(transitionLabel('PENDIENTE'), 'Pendiente');
});
