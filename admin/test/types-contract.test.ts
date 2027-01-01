import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('api/complaints.ts expone CRUD de tipos con includeInactive', () => {
  const src = read('api/complaints.ts');
  for (const token of [
    '/complaints/types',
    '/complaints/types/${id}',
    'includeInactive=true',
    'deleteComplaintType',
  ]) {
    assert.ok(src.includes(token), `api/complaints.ts debe contener ${token}`);
  }
  const patch = src.slice(src.indexOf('updateComplaintType'));
  assert.ok(patch.includes('apiClient.patch'));
  const del = src.slice(src.indexOf('deleteComplaintType'));
  assert.ok(del.includes('apiClient.delete'));
});

test('ComplaintTypesPage cubre alta, renombrado, activación y 409 al eliminar', () => {
  const src = read('pages/complaint-types/ComplaintTypesPage.tsx');
  for (const token of [
    "'Nuevo tipo'",
    "'Renombrar'",
    "'Desactivar'",
    'Este tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.',
    'deleteComplaintType',
  ]) {
    assert.ok(src.includes(token), `ComplaintTypesPage.tsx debe contener ${token}`);
  }
});
