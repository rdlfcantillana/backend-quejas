import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('client: withCredentials, Bearer en memoria, refresh single-flight, retry una vez, silentError', () => {
  const c = read('api/client.ts');
  assert.match(c, /withCredentials: true/);
  assert.match(c, /Authorization = `Bearer \$\{token\}`/);
  assert.match(c, /refreshPromise/);
  assert.match(c, /_retry/);
  assert.match(c, /login\|refresh\)\$/);
  assert.match(c, /change-password\)\$/);
  assert.match(c, /silentError/);
  assert.match(c, /Sesión expirada, inicia sesión nuevamente/);
});

test('auth store: accessToken no se persiste; solo user', () => {
  const s = read('stores/auth.store.ts');
  assert.match(s, /partialize: \(state\)\s*=>\s*\(\{\s*user: state\.user\s*\}\)/);
  assert.match(s, /name: 'ql-auth'/);
});

test('session: refresh al cargar sin access token', () => {
  const s = read('lib/session.ts');
  assert.match(s, /\/auth\/refresh/);
  assert.match(s, /bootstrapSession/);
});

test('login admin envía client admin y nada loguea tokens', () => {
  const a = read('api/auth.ts');
  assert.match(a, /client: 'admin'/);
  for (const f of ['api/client.ts', 'api/auth.ts', 'stores/auth.store.ts', 'lib/session.ts']) {
    const src = read(f);
    assert.doesNotMatch(src, /console\.(log|debug|info)\(/);
    assert.doesNotMatch(src, /localStorage\.setItem\([^)]*(token|Token)/);
  }
});
