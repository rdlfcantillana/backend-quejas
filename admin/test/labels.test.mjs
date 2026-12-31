import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANCEL_REASON_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
  EMPLOYEE_ROLE_OPTIONS,
  statusBadgeTone,
  cancelReasonLabel,
  roleLabel,
  statusLabel,
} from '../src/lib/labels.ts';
import {
  homePathForRole,
  canManageComplaints,
  isSe,
  isAdminRole,
} from '../src/lib/roles.ts';

test('etiquetas de rol y estado', () => {
  assert.deepEqual(ROLE_LABELS, {
    ADMIN: 'Administrador',
    SUPPORT: 'Soporte',
    SE: 'Agente SE',
    CIUDADANO: 'Ciudadano',
  });
  assert.deepEqual(STATUS_LABELS, {
    PENDIENTE: 'Pendiente',
    EN_PROCESO: 'En proceso',
    REALIZADO: 'Realizado',
    ANULADA: 'Anulada',
  });
  assert.deepEqual(STATUS_ORDER, ['PENDIENTE', 'EN_PROCESO', 'REALIZADO', 'ANULADA']);
  assert.deepEqual(CANCEL_REASON_LABELS, {
    DUPLICADA: 'Duplicada',
    NO_PROCEDE: 'No procede',
    FUERA_DE_ALCANCE: 'Fuera de alcance',
    RETIRADA_POR_CIUDADANO: 'Retirada por el ciudadano',
    OTRO: 'Otro',
  });
  assert.equal(cancelReasonLabel('DUPLICADA'), 'Duplicada');
  assert.equal(cancelReasonLabel('NO_PROCEDE'), 'No procede');
  assert.equal(cancelReasonLabel('FUERA_DE_ALCANCE'), 'Fuera de alcance');
  assert.equal(cancelReasonLabel('RETIRADA_POR_CIUDADANO'), 'Retirada por el ciudadano');
  assert.equal(cancelReasonLabel('OTRO'), 'Otro');
  assert.equal(cancelReasonLabel('desconocido'), '—');
  assert.equal(cancelReasonLabel(null), '—');
  assert.deepEqual(EMPLOYEE_ROLE_OPTIONS, [
    { value: 'ADMIN', label: 'Administrador' },
    { value: 'SUPPORT', label: 'Soporte' },
    { value: 'SE', label: 'Agente SE' },
  ]);
});

test('tono del badge por estado', () => {
  assert.equal(statusBadgeTone('PENDIENTE'), 'warning');
  assert.equal(statusBadgeTone('EN_PROCESO'), 'info');
  assert.equal(statusBadgeTone('REALIZADO'), 'success');
  assert.equal(statusBadgeTone('ANULADA'), 'neutral');
});

test('ruta de inicio por rol', () => {
  assert.equal(homePathForRole('SE'), '/my-complaints');
  assert.equal(homePathForRole('ADMIN'), '/dashboard');
  assert.equal(homePathForRole('SUPPORT'), '/dashboard');
  assert.equal(homePathForRole(null), '/dashboard');
});

test('labels toleran valores ausentes o desconocidos', () => {
  assert.equal(roleLabel(null), '—');
  assert.equal(roleLabel('SE'), 'Agente SE');
  assert.equal(statusLabel(null), '—');
  assert.equal(statusLabel('EN_PROCESO'), 'En proceso');
});

test('helpers de rol', () => {
  assert.equal(canManageComplaints('ADMIN'), true);
  assert.equal(canManageComplaints('SUPPORT'), true);
  assert.equal(canManageComplaints('SE'), false);
  assert.equal(isSe('SE'), true);
  assert.equal(isSe('ADMIN'), false);
  assert.equal(isAdminRole('ADMIN'), true);
  assert.equal(isAdminRole('SUPPORT'), false);
});
