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
  for (const [k, v] of Object.entries({ background: '#eef0ea', foreground: '#16232b', primary: '#0e4f55', 'primary-foreground': '#ffffff', accent: '#c07a00', 'accent-foreground': '#2a1a00', destructive: '#a1231b', 'success-foreground': '#0b4f39', 'warning-foreground': '#6b4200', 'info-foreground': '#124a6d', 'muted-foreground': '#4a5a56', ring: '#0e4f55' })) assert.ok(light.includes(`--${k}: ${v}`), `claro ${k}`);
  for (const [k, v] of Object.entries({ background: '#0c1417', foreground: '#e7ece9', primary: '#6cc5bf', 'primary-foreground': '#082e31', accent: '#e9b44c', 'success-foreground': '#86e3bd', 'warning-foreground': '#f2cb82', 'info-foreground': '#a9d3f0', 'muted-foreground': '#a6b6b9', ring: '#7fd2cc' })) assert.ok(dark.includes(`--${k}: ${v}`), `oscuro ${k}`);
});

test('escala, sombras, foco y movimiento reducido', () => {
  for (const s of ['--radius-md: 6px', '--radius-2xl: 16px', '--text-headline-lg:', '--text-label-caps:', '--shadow-card', '--shadow-modal', '@keyframes modal-panel-in', ':focus-visible', 'outline: 2px solid var(--ring)', '@media (prefers-reduced-motion: reduce)', '.skeleton', '.page-enter', '.surface-glow', '--elevation-2']) assert.ok(css.includes(s), s);
  assert.ok(!css.includes('fonts.googleapis.com') && !css.includes('fonts.gstatic.com'));
});

test('fuente empaquetada y zod jitless', () => {
  for (const w of ['400','500','600','700','800']) assert.ok(main.includes(`@fontsource/public-sans/${w}.css`));
  for (const w of ['400','500','600']) assert.ok(main.includes(`@fontsource/ibm-plex-mono/${w}.css`));
  assert.match(readFileSync(new URL('../src/lib/zod.ts', import.meta.url), 'utf8'), /z\.config\(\{ jitless: true \}\)/);
});
