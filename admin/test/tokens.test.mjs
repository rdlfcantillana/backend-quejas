import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8').toLowerCase();
const main = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
const tokens = ['background','foreground','card','card-foreground','surface','surface-container-low','surface-container','surface-container-high','primary','primary-foreground','primary-hover','primary-soft','primary-soft-foreground','secondary','secondary-foreground','secondary-soft','accent','accent-foreground','accent-soft','accent-soft-foreground','destructive','destructive-foreground','destructive-soft','destructive-strong','success','success-foreground','success-soft','warning','warning-foreground','warning-soft','info','info-foreground','info-soft','muted','muted-foreground','border','input','ring','ring-halo','outline','outline-variant','overlay'];

test('theme inline mapea todos los tokens', () => {
  for (const t of tokens) assert.match(css, new RegExp(`--color-${t}:\\s*var\\(--${t}\\)`), t);
});

test('paleta clara y oscura fijadas', () => {
  const [light, dark] = css.split('.dark');
  for (const [k, v] of Object.entries({ background: '#f7f7fb', foreground: '#131a2a', primary: '#3730a3', 'primary-foreground': '#ffffff', accent: '#f59e0b', 'accent-foreground': '#3b2500', destructive: '#b91c1c', 'success-foreground': '#065f46', 'warning-foreground': '#92400e', 'info-foreground': '#1e3a8a', 'muted-foreground': '#4b5563', ring: '#3730a3' })) assert.ok(light.includes(`--${k}: ${v}`), `claro ${k}`);
  for (const [k, v] of Object.entries({ background: '#0b0d16', foreground: '#e8eaf6', primary: '#a5b4fc', 'primary-foreground': '#141b4d', accent: '#fbbf24', 'success-foreground': '#6cf8bb', 'warning-foreground': '#fcd34d', 'info-foreground': '#bfdbfe', 'muted-foreground': '#a5aec8', ring: '#a5b4fc' })) assert.ok(dark.includes(`--${k}: ${v}`), `oscuro ${k}`);
});

test('escala, sombras, foco y movimiento reducido', () => {
  for (const s of ['--radius-md: 10px', '--radius-2xl: 20px', '--text-headline-lg:', '--text-label-caps:', '--shadow-card', '--shadow-modal', '@keyframes modal-panel-in', ':focus-visible', 'outline: 2px solid var(--ring)', '@media (prefers-reduced-motion: reduce)', '.skeleton', '.page-enter', '.surface-glow', '--elevation-2']) assert.ok(css.includes(s), s);
  assert.ok(!css.includes('fonts.googleapis.com') && !css.includes('fonts.gstatic.com'));
});

test('fuente empaquetada y zod jitless', () => {
  for (const w of ['400','500','600','700','800']) assert.ok(main.includes(`@fontsource/plus-jakarta-sans/${w}.css`));
  assert.match(readFileSync(new URL('../src/lib/zod.ts', import.meta.url), 'utf8'), /z\.config\(\{ jitless: true \}\)/);
});
