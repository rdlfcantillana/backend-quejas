import test from 'node:test';
import assert from 'node:assert/strict';
import { truncate, fullName, initials } from '../src/lib/format.ts';
import { formatDate } from '../src/lib/date.ts';

test('truncate agrega elipsis solo si excede el máximo', () => {
  assert.equal(truncate('abcdefghij', 5), 'abcde…');
  assert.equal(truncate('abc', 5), 'abc');
});

test('fullName une nombre y apellido, o usa guion si falta', () => {
  assert.equal(fullName({ name: 'Ana', lastname: 'Pérez' }), 'Ana Pérez');
  assert.equal(fullName(null), '—');
  assert.equal(fullName(undefined), '—');
});

test('initials toma la inicial del nombre y del apellido', () => {
  assert.equal(initials('ana pérez'), 'AP');
});

test('formatDate incluye el año', () => {
  assert.ok(formatDate('2026-12-30T12:00:00.000Z').includes('2026'));
});
