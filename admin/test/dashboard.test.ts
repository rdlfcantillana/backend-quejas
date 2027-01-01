import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('api/complaints.ts cubre endpoints de quejas', () => {
  const src = read('api/complaints.ts');
  for (const token of [
    '/complaints/stats',
    '/complaints',
    '/complaints/assigned',
    '/complaints/${id}',
    '/assign',
    '/unassign',
    '/status',
    '/responses',
  ]) {
    assert.ok(src.includes(token), `api/complaints.ts debe contener ${token}`);
  }
});

test('DashboardPage usa stats y últimas quejas con polling y estados', () => {
  const src = read('pages/dashboard/DashboardPage.tsx');
  for (const token of [
    'refetchInterval: 60_000',
    'listAssignedComplaints',
    'Sin asignar',
    'Mis asignadas',
    'Aún no hay quejas',
  ]) {
    assert.ok(src.includes(token), `DashboardPage.tsx debe contener ${token}`);
  }
  assert.doesNotMatch(src, /recharts|chart\.js/);
});

test('SE tiene Dashboard en su navegación', () => {
  const nav = read('components/layout/nav-config.ts');
  const seBlock = nav.slice(nav.indexOf('const SE_SECTIONS'), nav.indexOf('export function getNavSections'));
  assert.ok(seBlock.includes("to: '/dashboard'"), 'SE debe ver Dashboard');
  assert.ok(seBlock.includes("label: 'Dashboard'"));
});
