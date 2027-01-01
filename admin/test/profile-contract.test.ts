import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const SRC = new URL('../src', import.meta.url).pathname;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|ts)$/.test(name) ? [p] : [];
  });
}

test('ProfilePage: datos personales, contraseña y modo forzado', () => {
  const src = read('pages/profile/ProfilePage.tsx');
  for (const token of [
    'getMe',
    'updateMe',
    'ChangePasswordModal',
    'forced',
    'Mi perfil',
    'Datos actualizados',
  ]) {
    assert.ok(src.includes(token), `ProfilePage.tsx debe contener ${token}`);
  }
});

test('Header: cerrar sesión llama al API y limpia la sesión', () => {
  const src = read('components/layout/Header.tsx');
  for (const token of ['authApi.logout', 'Cerrar sesión']) {
    assert.ok(src.includes(token), `Header.tsx debe contener ${token}`);
  }
});

test('ningún archivo de src registra tokens, requests ni headers en consola', () => {
  for (const file of walk(SRC)) {
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(
      src,
      /console\.(log|debug|info)\([^)]*(token|Token|request|headers)/,
      `${file.replace(SRC, 'src')} no debe imprimir tokens, requests ni headers`,
    );
    assert.doesNotMatch(src, /console\.(log|debug|info)\(/, `${file.replace(SRC, 'src')} no debe usar console`);
  }
});
