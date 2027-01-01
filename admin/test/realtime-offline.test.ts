import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('realtime.ts escucha offline/online del navegador y usa resolveRealtimeConnected', () => {
  const src = read('api/realtime.ts');
  for (const token of [
    "window.addEventListener('offline'",
    "window.addEventListener('online'",
    "window.removeEventListener('offline'",
    "window.removeEventListener('online'",
    'navigator.onLine',
    'resolveRealtimeConnected',
  ]) {
    assert.ok(src.includes(token), `api/realtime.ts debe contener ${token}`);
  }
});
