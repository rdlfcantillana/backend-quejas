import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('package.json fija scripts, deps del stack y nada de Next.js', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.test, 'node --test "test/*.test.ts"');
  assert.match(pkg.scripts.build, /tsc -b && vite build/);
  assert.equal(pkg.scripts.lint, 'oxlint --deny-warnings');
  for (const dep of ['react', 'react-dom', 'react-router-dom', '@tanstack/react-query', 'zustand', 'zod', 'react-hook-form', '@hookform/resolvers', 'axios', 'sonner', 'lucide-react', 'clsx', 'tailwind-merge', '@fontsource/public-sans']) {
    assert.ok(pkg.dependencies[dep], `falta ${dep}`);
  }
  assert.equal(pkg.dependencies.next, undefined);
  for (const dep of ['vite', 'typescript', 'oxlint', '@vitejs/plugin-react', '@tailwindcss/vite', 'tailwindcss']) {
    assert.ok(pkg.devDependencies[dep], `falta devDep ${dep}`);
  }
});

test('vite: alias @ y proxy /api a :4000', () => {
  const cfg = read('vite.config.ts');
  assert.match(cfg, /'@':\s*path\.resolve\(import\.meta\.dirname, '\.\/src'\)/);
  assert.match(cfg, /'\/api':/);
  assert.match(cfg, /http:\/\/localhost:4000/);
  assert.match(cfg, /port:\s*5173/);
});

test('tsconfig: strict y paths @/*', () => {
  const app = JSON.parse(read('tsconfig.app.json'));
  assert.equal(app.compilerOptions.strict, true);
  assert.deepEqual(app.compilerOptions.paths, { '@/*': ['src/*'] });
});

test('index.html: es, root, título de marca y script de tema pre-React', () => {
  const html = read('index.html');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /id="root"/);
  assert.match(html, /Línea de Quejas/);
  assert.match(html, /localStorage\.getItem\('ql-theme'\)/);
  assert.match(html, /classList\.add\('dark'\)/);
});

test('.env.example documenta la base del API', () => {
  assert.match(read('.env.example'), /^VITE_API_URL=\/api\/v1$/m);
});
