import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canRespond } from '../src/lib/complaints.ts';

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
    "'Iniciar atención'",
  ]) {
    assert.ok(src.includes(token), `ComplaintDetailPage.tsx debe contener ${token}`);
  }
});
