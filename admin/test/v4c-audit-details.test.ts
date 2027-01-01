import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditDescription, auditDetailsJson } from '../src/lib/audit.ts';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('auditDescription: estado y reapertura muestran transición legible', () => {
  assert.equal(
    auditDescription('complaint.status', { from: 'PENDIENTE', to: 'EN_PROCESO' }),
    'Pendiente → En proceso',
  );
  assert.equal(
    auditDescription('complaint.reopen', { from: 'REALIZADO', to: 'EN_PROCESO' }),
    'Realizado → En proceso',
  );
  assert.equal(
    auditDescription('complaint.status', { to: 'REALIZADO' }),
    'Estado: Realizado',
  );
  assert.equal(auditDescription('complaint.status', { from: 'x' }), 'Estado: —');
  assert.equal(auditDescription('complaint.status', null), '');
});

test('auditDescription: calificación ignora valores no numéricos', () => {
  assert.equal(
    auditDescription('complaint.rating', { rating: 4 }),
    'Calificación: 4/5',
  );
  assert.equal(auditDescription('complaint.rating', { rating: '5' }), '');
  assert.equal(auditDescription('complaint.rating', {}), '');
});

test('auditDescription: edición mapea campos y transición de prioridad', () => {
  assert.equal(
    auditDescription('complaint.edit', { fields: ['description', 'priority'] }),
    'Campos: descripción, prioridad',
  );
  assert.equal(
    auditDescription('complaint.edit', { fields: ['typeId', 'dueAt'] }),
    'Campos: tipo, dueAt',
  );
  assert.equal(
    auditDescription('complaint.edit', {
      fields: ['description', 'priority'],
      fromPriority: 'MEDIA',
      toPriority: 'ALTA',
    }),
    'Campos: descripción, prioridad · Prioridad: Media → Alta',
  );
  assert.equal(
    auditDescription('complaint.edit', {
      fields: [],
      fromPriority: 'BAJA',
      toPriority: 'ALTA',
    }),
    'Prioridad: Baja → Alta',
  );
});

test('auditDescription: duplicado usa el id corto', () => {
  assert.equal(
    auditDescription('complaint.duplicate', {
      duplicateOfId: '12345678-abcd-4ef0-9999-abcdefabcdef',
    }),
    'Duplicada de la queja 12345678',
  );
  assert.equal(
    auditDescription('complaint.duplicate', {}),
    'Duplicada de otra queja',
  );
});

test('auditDescription: acciones fijas ignoran ids crudos', () => {
  assert.equal(
    auditDescription('complaint.assign', {
      assignedToId: '12345678-abcd-4ef0-9999-abcdefabcdef',
    }),
    'Asignada a un agente',
  );
  assert.equal(
    auditDescription('complaint.unassign', { assignedToId: 'abc' }),
    'Desasignada',
  );
  assert.equal(
    auditDescription('complaint.response', { responseId: 'abc' }),
    'Respuesta enviada',
  );
  assert.equal(
    auditDescription('complaint.message', { messageId: 'abc' }),
    'Mensaje del ciudadano',
  );
  assert.equal(
    auditDescription('complaint.delete', { deletedBy: 'abc' }),
    'Queja eliminada',
  );
});

test('auditDescription: usuarios usan etiquetas de rol y campos mapeados', () => {
  assert.equal(
    auditDescription('user.create', { role: 'ADMIN' }),
    'Empleado creado (rol: Administrador)',
  );
  assert.equal(
    auditDescription('user.create', { role: 'SE' }),
    'Empleado creado (rol: Agente SE)',
  );
  assert.equal(
    auditDescription('user.update', {
      fields: ['name', 'lastname', 'email', 'role', 'isActive'],
    }),
    'Campos: nombre, apellido, correo, rol, activo',
  );
  assert.equal(auditDescription('user.delete', null), 'Usuario eliminado');
  assert.equal(auditDescription('user.restore', null), 'Cuenta restaurada');
  assert.equal(
    auditDescription('user.revoke_sessions', { userId: 'abc' }),
    'Sesiones cerradas',
  );
  assert.equal(
    auditDescription('user.force_password_change', { userId: 'abc' }),
    'Cambio de contraseña forzado',
  );
});

test('auditDescription: ajustes unen solo claves presentes', () => {
  assert.equal(
    auditDescription('settings.update', {
      orgName: 'Municipalidad',
      supportEmail: 'soporte@municipalidad.gob',
    }),
    'Nombre: Municipalidad · Correo de soporte: soporte@municipalidad.gob',
  );
  assert.equal(
    auditDescription('settings.update', { supportEmail: 'soporte@x.gob' }),
    'Correo de soporte: soporte@x.gob',
  );
  assert.equal(auditDescription('settings.update', {}), '');
});

test('auditDescription: fallback muestra key: value y omite claves Id', () => {
  assert.equal(
    auditDescription('tipo.creado', {
      nombre: 'Agua',
      tipoId: '12345678-abcd',
      activo: true,
      orden: 2,
      etiquetas: ['a', 'b'],
      interno: { oculto: true },
    }),
    'nombre: Agua · activo: sí · orden: 2 · etiquetas: a, b',
  );
  assert.equal(
    auditDescription('accion.desconocida', { complaintId: 'abc' }),
    '',
  );
});

test('auditDescription: entradas vacías devuelven cadena vacía', () => {
  assert.equal(auditDescription('complaint.status', null), '');
  assert.equal(auditDescription('complaint.status', undefined), '');
  assert.equal(auditDescription('complaint.edit', {}), '');
  assert.equal(auditDescription(null, { a: 1 }), '');
  assert.equal(auditDescription(undefined, { a: 1 }), '');
});

test('auditDetailsJson: JSON indentado y vacío para nulos', () => {
  assert.equal(
    auditDetailsJson({ from: 'PENDIENTE', to: 'EN_PROCESO' }),
    '{\n  "from": "PENDIENTE",\n  "to": "EN_PROCESO"\n}',
  );
  assert.equal(auditDetailsJson(null), '');
});

test('AuditPage y ComplaintDetailPage renderizan descripción legible y Ver datos', () => {
  const auditPage = read('pages/audit/AuditPage.tsx');
  for (const token of [
    'auditDescription',
    'AuditDetailsDisclosure',
    'Ver datos',
    'auditDetailsJson',
    '<details',
    '<pre',
    'whitespace-pre-wrap break-words',
    'EntityReference',
    'to={`/complaints/${entityId}`}',
    'focus-visible:outline',
  ]) {
    assert.ok(auditPage.includes(token), `AuditPage.tsx debe contener ${token}`);
  }
  const detail = read('pages/complaints/ComplaintDetailPage.tsx');
  assert.ok(detail.includes('auditDescription'));
});
