import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  allowedStatusTransitions,
  canRespond,
  transitionLabel,
} from '../src/lib/complaints.ts';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('canRespond: solo el agente SE asignado puede responder', () => {
  assert.equal(canRespond('PENDIENTE', 'SE', true), true);
  assert.equal(canRespond('EN_PROCESO', 'SE', true), true);
  assert.equal(canRespond('PENDIENTE', 'SE', false), false);
  assert.equal(canRespond('REALIZADO', 'ADMIN', false), false);
  assert.equal(canRespond('PENDIENTE', 'ADMIN', true), false);
  assert.equal(canRespond('EN_PROCESO', 'SUPPORT', false), false);
  assert.equal(canRespond('PENDIENTE', 'SUPPORT', true), false);
  assert.equal(canRespond('PENDIENTE', null, false), false);
  assert.equal(canRespond('ANULADA', 'SE', true), false);
});

test('allowedStatusTransitions: ADMIN y SUPPORT nunca transicionan; SE asignado avanza un paso', () => {
  for (const status of ['PENDIENTE', 'EN_PROCESO', 'REALIZADO', 'ANULADA'] as const) {
    assert.deepEqual(allowedStatusTransitions(status, 'ADMIN', false), []);
    assert.deepEqual(allowedStatusTransitions(status, 'SUPPORT', false), []);
  }
  assert.deepEqual(allowedStatusTransitions('PENDIENTE', 'SE', true), ['EN_PROCESO']);
  assert.deepEqual(allowedStatusTransitions('EN_PROCESO', 'SE', true), ['REALIZADO']);
  assert.deepEqual(allowedStatusTransitions('PENDIENTE', 'SE', false), []);
});

test('ComplaintDetailPage expone detalle, respuestas, enlace OSM y acciones SE', () => {
  const src = read('pages/complaints/ComplaintDetailPage.tsx');
  for (const token of [
    'openstreetmap.org',
    'rel="noopener noreferrer"',
    'refetchInterval: 60_000',
    "'Aún no hay respuestas para esta queja.'",
    "'Enviar respuesta'",
    'Solo el agente SE asignado puede responder esta queja.',
    'StatusPipeline',
    'AssignmentPanel',
    'Editar queja',
    'Marcar como duplicada',
  ]) {
    assert.ok(src.includes(token), `ComplaintDetailPage.tsx debe contener ${token}`);
  }
  assert.ok(
    !src.includes('handleSelectTransition'),
    'ComplaintDetailPage.tsx no debe conservar el select de estado de ADMIN',
  );
  assert.ok(
    !src.includes("allowedStatusTransitions(complaint.status, 'ADMIN'"),
    'ComplaintDetailPage.tsx no debe forzar transiciones de ADMIN',
  );
  const pipeline = read('components/complaints/StatusPipeline.tsx');
  for (const token of [
    'transitionLabel',
    'Solo el agente SE asignado puede cambiar el estado de esta queja.',
    'Asigna primero la queja a un agente SE para que pueda atenderla.',
    'La queja ya está finalizada.',
    "aria-current={isCurrent ? 'step' : undefined}",
    'Actual',
  ]) {
    assert.ok(pipeline.includes(token), `StatusPipeline.tsx debe contener ${token}`);
  }
  assert.ok(
    !pipeline.includes('Cambiar estado'),
    'StatusPipeline.tsx no debe ofrecer el select de estado de ADMIN',
  );
});

test('transitionLabel: acciones primarias de estado', () => {
  assert.equal(transitionLabel('EN_PROCESO'), 'Iniciar atención');
  assert.equal(transitionLabel('REALIZADO'), 'Marcar como realizada');
  assert.equal(transitionLabel('PENDIENTE'), 'Pendiente');
});
