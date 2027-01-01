import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { userListParams } from '../src/lib/users.ts';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('userListParams omite vacíos, recorta q y conserva booleanos y números', () => {
  assert.deepEqual(
    userListParams({ page: 1, limit: 20, q: ' ana ', role: 'SE', isActive: true }),
    { page: 1, limit: 20, q: 'ana', role: 'SE', isActive: true },
  );
  assert.deepEqual(userListParams({ deleted: true }), { deleted: true });
  assert.deepEqual(userListParams({ q: '' }), {});
});

test('UsersPage cubre creación de empleados, 409 abierto y acciones', () => {
  const src = read('pages/users/UsersPage.tsx');
  for (const token of [
    'OPEN_COMPLAINTS_CODE',
    "'/complaints?assignedToId=",
    "'Nuevo empleado'",
    'generateInitialPassword',
    "'Empleado creado'",
  ]) {
    assert.ok(src.includes(token), `UsersPage.tsx debe contener ${token}`);
  }
});

test('api/users.ts expone CRUD y restauración de usuarios', () => {
  const src = read('api/users.ts');
  for (const token of ["'/users'", '/users/${id}', '/users/${id}/restore']) {
    assert.ok(src.includes(token), `api/users.ts debe contener ${token}`);
  }
});
