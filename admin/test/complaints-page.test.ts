import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildComplaintsQuery } from '../src/lib/complaints.ts';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('buildComplaintsQuery conserva assignedToId', () => {
  assert.equal(buildComplaintsQuery({ assignedToId: 'abc' }), '?assignedToId=abc');
});

test('ComplaintsPage cubre bandeja y mis quejas con acciones y modal', () => {
  const src = read('pages/complaints/ComplaintsPage.tsx');
  for (const token of [
    'listAssignedComplaints',
    'AssignModal',
    'deleteComplaint',
    "'Sin asignar'",
    'useSearchParams',
  ]) {
    assert.ok(src.includes(token), `ComplaintsPage.tsx debe contener ${token}`);
  }
});

test('api/users.ts consulta carga de agentes SE', () => {
  assert.ok(read('api/users.ts').includes('/users/se/workload'));
});

test('api/complaints.ts expone bandeja asignada y tipos', () => {
  const src = read('api/complaints.ts');
  assert.ok(src.includes('/complaints/assigned'));
  assert.ok(src.includes('/complaints/types'));
});
