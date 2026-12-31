# Panel administrativo — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir la SPA del panel administrativo de **Línea de Quejas** en `admin/` (Vite 8 + React 19 + TS + Tailwind 4 + React Router 7 + React Query 5 + zustand 5 + zod 4) que consume la API NestJS en `/api/v1`, con identidad visual propia (índigo profundo + ámbar), WCAG 2.2 AA, responsive 360/768/1280, temas claro/oscuro y cobertura completa de ADMIN, SUPPORT y SE.

**Architecture:** SPA pura. Un shell protegido (`MainLayout` = Sidebar + Header + `<Outlet/>`) con rutas por rol vía `ProtectedRoute` (allowlist + gate `mustChangePassword`) y páginas diferidas con `React.lazy`. Sesión en zustand: access token solo en memoria, `user` en localStorage; refresh por cookie HttpOnly `ql_rt` (`withCredentials: true`) con single-flight. Datos con React Query (`refetchInterval` 20–30 s, sin websockets). Un cliente axios único. Componentes en tres capas: `components/ui` (primitivos), `components/shared` (compuestos), `components/layout` (shell). Lógica pura en `src/lib/*.ts` (sin alias `@/` ni React) testeable con `node --test`.

**Tech Stack:** Vite 8.1.x, React 19.2.x, TypeScript ~6.0.x (strict), Tailwind CSS 4.3.x vía `@tailwindcss/vite`, React Router 7.18.x (`react-router-dom`), TanStack Query 5.101.x, zustand 5.0.x, zod 4.6.x + `@hookform/resolvers` 5.5.x, react-hook-form 7.83.x, axios 1.18.x, sonner 2.0.x, lucide-react 1.x, clsx 2.1.x, tailwind-merge 3.6.x, `@fontsource/plus-jakarta-sans`, oxlint 1.71.x.

**Spec:** ../../specs/2026-12-30-plataforma-quejas-design.md

## Global Constraints

- Stack, versiones y convenciones del spec §8 y de la referencia `/Users/rodolfocantillana/proyectos/veterinaria/frontend`. Node 20+ (`node --test` importa `.ts` con type stripping: los archivos `src/lib/*.ts` que importan los tests usan solo sintaxis TS erasable — sin `enum`, `namespace` ni decoradores — y no importan React ni rutas `@/`).
- **Prohibido Next.js**: sin Server Components, Server Actions, Route Handlers ni paquetes `next`. Solo Vite SPA. Nada de fetching fuera de axios + React Query.
- **Solo tokens**: prohibido hex/rgb/hsl/oklch crudos en `.tsx` y en `.ts` de UI. Colores, radios, sombras y tipografía salen de `src/index.css` (`@theme inline`) vía utilidades (`bg-primary`, `text-muted-foreground`, `rounded-lg`, `shadow-card`, `text-headline-md`). `test/no-hex.test.mjs` lo vigila.
- **Copy en español LATAM**, presente, sin signos de admiración ni tecnicismos. El mensaje legible del API se muestra tal cual.
- **WCAG 2.2 AA** en claro y oscuro: 4.5:1 texto normal, 3:1 texto grande y elementos no textuales significativos; foco visible (`outline` 2 px `--ring`, offset 2); navegación por teclado completa (modal con foco atrapado, Escape, retorno de foco); targets ≥24×24 CSS px (44 px en acciones táctiles); los estados nunca se comunican solo por color (color + texto/icono).
- **Responsive 360 / 768 / 1280** mobile first, sin desbordes horizontales: tablas con scroll propio y tarjetas apiladas en móvil.
- **Temas claro y oscuro** (`mode: 'light' | 'dark' | 'system'`), script inline pre-React en `index.html` (clave localStorage `ql-theme`); `prefers-reduced-motion` anula animaciones y transiciones.
- **Login admin** siempre `POST /auth/login` con `{ identifier, password, client: 'admin' }`.
- **Sesión**: access token solo en memoria (`useAuthStore.accessToken`, nunca en localStorage/sessionStorage); refresh por cookie HttpOnly `ql_rt` con `withCredentials: true`; `user` persistido solo con `{ id, name, lastname, email, role, mustChangePassword }`. **Nunca se loguea un token** (ni `console.log`, ni toasts, ni mensajes de error) y jamás se guarda `refreshToken` en el cliente web.
- **401**: refresh single-flight → retry una vez → si el refresh falla, limpiar sesión, toast "Sesión expirada, inicia sesión nuevamente" y `/login`. Las rutas `/auth/login`, `/auth/refresh`, `/auth/forgot-password`, `/auth/verify-reset-code` y `/auth/reset-password` no disparan refresh ni toast global.
- **Envelope** éxito `{ success, message, data?, meta? }`; error `{ success: false, message, error: { code, fields?, details? } }`; paginación `meta: { page, limit, total, totalPages }`. Nada de formas planas alternas.
- **Sin librerías de gráficas** (recharts/chart.js prohibidos en v1): stats con `StatCard` y cifras `tabular-nums`. **Iconos solo `lucide-react`** (decorativos con `aria-hidden`).
- **Sin PWA en v1**: no se crean `manifest.json` ni service worker (el spec no los exige).
- **zod v4** se importa siempre desde `@/lib/zod` (con `z.config({ jitless: true })` por la CSP estricta).

## Review Focus

1. Inputs no cubiertos: filtros combinados y vacíos, `q` con espacios o acentos, página fuera de rango tras filtrar, 0 resultados vs error vs loading.
2. Modos de falla: 401 con refresh vencido, 403 `PASSWORD_CHANGE_REQUIRED`, 409 `USER_HAS_OPEN_COMPLAINTS` (con `details.count` y enlace a la bandeja filtrada), 409 al borrar tipo de queja con quejas, 429 throttler, red caída.
3. Cada test declarado pertenece a la tarea que lo crea; ninguna tarea queda sin verificación y ningún paso "pass" se afirma sin comando y salida reales.
4. Tokens y AA: ningún hex en `.tsx`; contraste verificado sobre el par real usado (no sobre el token aislado) en claro y oscuro; foco visible y reduced-motion comprobados en navegador.
5. Interfaces: cada nombre/tipo exportado coincide entre tareas (Consumes/Produces) y con el contrato del spec (`/api/v1`, payloads y envelope verbatim). Cualquier suposición de contrato está aislada en un solo archivo y anotada en Riesgos.

---

### Task 1: Scaffold de `admin/` (Vite 8 + React 19 + TS + Tailwind 4 + oxlint)

**Files:**
- Create: `admin/package.json`, `admin/vite.config.ts`, `admin/tsconfig.json`, `admin/tsconfig.app.json`, `admin/tsconfig.node.json`, `admin/.oxlintrc.json`, `admin/.gitignore`, `admin/.env.example`, `admin/index.html`, `admin/public/favicon.svg`, `admin/src/vite-env.d.ts`, `admin/src/main.tsx`, `admin/src/App.tsx`, `admin/src/index.css` (placeholder), `admin/test/scaffold.test.mjs`

**Interfaces:**
- Consumes: nada.
- Produces: scripts npm `dev`, `build` (`tsc -b && vite build`), `lint` (`oxlint --deny-warnings`), `preview`, `test` (`node --test "test/*.test.mjs"`); alias `@` → `admin/src`; proxy de dev `/api` → `http://localhost:4000`; `import.meta.env.VITE_API_URL` tipado.

- [ ] **Step 1: test de andamiaje (falla primero)**

`admin/test/scaffold.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('package.json fija scripts, deps del stack y nada de Next.js', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.test, 'node --test "test/*.test.mjs"');
  assert.match(pkg.scripts.build, /tsc -b && vite build/);
  assert.equal(pkg.scripts.lint, 'oxlint --deny-warnings');
  for (const dep of ['react', 'react-dom', 'react-router-dom', '@tanstack/react-query', 'zustand', 'zod', 'react-hook-form', '@hookform/resolvers', 'axios', 'sonner', 'lucide-react', 'clsx', 'tailwind-merge', '@fontsource/plus-jakarta-sans']) {
    assert.ok(pkg.dependencies[dep], `falta ${dep}`);
  }
  assert.equal(pkg.dependencies.next, undefined);
  for (const dep of ['vite', 'typescript', 'oxlint', '@vitejs/plugin-react', '@tailwindcss/vite', 'tailwindcss']) {
    assert.ok(pkg.devDependencies[dep], `falta devDep ${dep}`);
  }
});

test('vite: alias @ y proxy /api a :4000', () => {
  const cfg = read('vite.config.ts');
  assert.match(cfg, /'@':\s*path\.resolve\(__dirname, '\.\/src'\)/);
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
```

Run: `cd admin && npm test`
Expected: FAIL — `ENOENT: no such file or directory, open '.../admin/package.json'`.

- [ ] **Step 2: crear el andamiaje**

`admin/package.json` (mismo formato que Vetia):
- `name: "linea-de-quejas-admin"`, `private: true`, `version: "0.1.0"`, `type: "module"`.
- `dependencies`: `@fontsource/plus-jakarta-sans ^5.2.0`, `@hookform/resolvers ^5.5.7`, `@tanstack/react-query ^5.101.4`, `axios ^1.18.1`, `clsx ^2.1.1`, `lucide-react ^1.27.0`, `react ^19.2.7`, `react-dom ^19.2.7`, `react-hook-form ^7.83.0`, `react-router-dom ^7.18.1`, `sonner ^2.0.7`, `tailwind-merge ^3.6.0`, `zod ^4.6.7`, `zustand ^5.0.14`.
- `devDependencies`: `@tailwindcss/vite ^4.3.3`, `@types/node ^24.13.3`, `@types/react ^19.2.17`, `@types/react-dom ^19.2.3`, `@vitejs/plugin-react ^6.0.3`, `oxlint ^1.71.0`, `tailwindcss ^4.3.3`, `typescript ~6.0.2`, `vite ^8.1.1`.
- `scripts`: `dev: "vite"`, `build: "tsc -b && vite build"`, `lint: "oxlint --deny-warnings"`, `preview: "vite preview"`, `test: "node --test \"test/*.test.mjs\""`.

`admin/vite.config.ts` (base Vetia simplificada): `plugins: [react(), tailwindcss()]`; `resolve.alias { '@': path.resolve(__dirname, './src') }`; `server { host: true, port: 5173, proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: true } } }`; `build.rollupOptions.output.codeSplitting.groups` con `vendor-react` igual que Vetia.

`admin/tsconfig.json` (references a app/node), `admin/tsconfig.app.json` (idéntico a Vetia: `target ES2020`, `strict: true`, `noEmit`, `jsx: react-jsx`, `moduleResolution: bundler`, `paths { "@/*": ["src/*"] }`, `include ["src"]`), `admin/tsconfig.node.json` (`include ["vite.config.ts"]`, `module ESNext`, `moduleResolution bundler`, `types ["node"]`, `noEmit`).

`admin/.oxlintrc.json`: copia exacta de Vetia (`plugins ["react","typescript","oxc"]`, `react/rules-of-hooks: error`, `react/only-export-components: warn`).

`admin/.gitignore`: `node_modules`, `dist`, `.env`, `.env.local`, `*.local`, `node_modules/.tmp`.

`admin/.env.example`: `VITE_API_URL=/api/v1`.

`admin/index.html`: `lang="es"`, `viewport-fit=cover`, `theme-color` `#f7f7fb` y `#0b0d16` (media `prefers-color-scheme: dark`), `title` "Línea de Quejas", favicon `/favicon.svg` (SVG simple de marca, sin texto), `<div id="root">`, `<script type="module" src="/src/main.tsx">`, y script inline de tema que lee `localStorage.getItem('ql-theme')`, parsea `JSON.parse(stored).state?.mode` y agrega `dark` a `documentElement` si `mode === 'dark'` o (`mode !== 'light'` y `matchMedia('(prefers-color-scheme: dark)').matches`).

`admin/src/vite-env.d.ts`: `/// <reference types="vite/client" />`.

`admin/src/index.css`: solo `@import "tailwindcss";` (se completa en Task 2).

`admin/src/main.tsx`:
```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

`admin/src/App.tsx` provisional: `export default function App() { return <h1>Línea de Quejas</h1>; }`.

- [ ] **Step 3: instalar y verificar que pasa**

Run: `cd admin && npm install`
Run: `cd admin && npm test` → PASS (5 tests).
Run: `cd admin && npx tsc -b --noEmit` → sin errores.
Run: `cd admin && npm run lint` → sin errores.
Run: `cd admin && npm run build` → `dist/index.html` + assets.
Si `@fontsource/plus-jakarta-sans` no resuelve la versión, ejecutar `npm view @fontsource/plus-jakarta-sans version` y fijar esa.

- [ ] **Step 4: commit**

```bash
git add admin && git commit -m "chore(admin): scaffold Vite+React+TS SPA with Tailwind 4 and oxlint"
```

---

### Task 2: Identidad visual — tokens, tipografía y base

**Files:**
- Modify: `admin/src/index.css`
- Create: `admin/test/tokens.test.mjs`, `admin/src/lib/zod.ts`, `admin/src/lib/cn.ts`, `admin/DESIGN.md`

**Interfaces:**
- Consumes: scaffold de Task 1.
- Produces: tokens Tailwind (utilidades) `bg-background`, `text-foreground`, `bg-card`, `bg-surface-container-low|-container|-high`, `bg-primary`, `text-primary-foreground`, `bg-primary-hover`, `bg-primary-soft`, `text-primary-soft-foreground`, `bg-secondary`, `bg-accent`, `text-accent-foreground`, `bg-accent-soft`, `text-accent-soft-foreground`, `bg-destructive`, `text-destructive`, `bg-destructive-soft`, `text-destructive-strong`, `bg-success`, `text-success-foreground`, `bg-success-soft`, `bg-warning`, `text-warning-foreground`, `bg-warning-soft`, `bg-info`, `text-info-foreground`, `bg-info-soft`, `bg-muted`, `text-muted-foreground`, `border-border`, `border-input`, `outline-ring`, `bg-overlay`; tipografía `font-sans`, `font-display`, `text-display`, `text-headline-xl`, `text-headline-lg`, `text-headline-md`, `text-headline-sm`, `text-body-md`, `text-label-md`, `text-label-caps`; radios `rounded-sm|md|lg|xl|2xl` (4/10/16/16/20 px); sombras `shadow-card`, `shadow-overlay`, `shadow-modal`, `shadow-chip`, `shadow-segment`; utilidades `.fluid-container`, `.grid-fluid`, `.modal-overlay`, `.modal-panel`, `.skeleton`, `.page-enter`, `.focus-halo`, `.surface-glow`. Re-exporta `z` desde `@/lib/zod` y `cn` desde `@/lib/cn`.

**Paleta fijada (claro, `:root`)** — pares texto/fondo usados cumplen AA (≥4.5:1 texto normal):

| Token | Valor | Token | Valor |
|---|---|---|---|
| `--background` | `#f7f7fb` | `--foreground` | `#131a2a` |
| `--card` | `#ffffff` | `--card-foreground` | `#131a2a` |
| `--surface` | `#ffffff` | `--surface-container-low` | `#eef0f9` |
| `--surface-container` | `#e4e8f6` | `--surface-container-high` | `#dae0f2` |
| `--primary` | `#3730a3` | `--primary-foreground` | `#ffffff` |
| `--primary-hover` | `#2a2478` | `--primary-soft` | `#e0e2fb` |
| `--primary-soft-foreground` | `#2b2680` | `--secondary` | `#4f46e5` |
| `--secondary-foreground` | `#ffffff` | `--secondary-soft` | `#e0e7ff` |
| `--accent` | `#f59e0b` | `--accent-foreground` | `#3b2500` |
| `--accent-soft` | `#fef3c7` | `--accent-soft-foreground` | `#92400e` |
| `--destructive` | `#b91c1c` | `--destructive-foreground` | `#ffffff` |
| `--destructive-soft` | `#fee2e2` | `--destructive-strong` | `#7f1d1d` |
| `--success` | `#047857` | `--success-foreground` | `#065f46` |
| `--success-soft` | `#d1fae5` | `--warning` | `#b45309` |
| `--warning-foreground` | `#92400e` | `--warning-soft` | `#fef3c7` |
| `--info` | `#1d4ed8` | `--info-foreground` | `#1e3a8a` |
| `--info-soft` | `#dbeafe` | `--muted` | `#eef0f9` |
| `--muted-foreground` | `#4b5563` | `--border` | `#e2e6f3` |
| `--outline` | `#6b7280` | `--outline-variant` | `#c7cee4` |
| `--input` | `#c3cae0` | `--ring` | `#3730a3` |
| `--ring-halo` | `rgb(55 48 163 / 0.12)` | `--overlay` | `rgb(19 26 42 / 0.45)` |

**Paleta fijada (`.dark`)**:

| Token | Valor | Token | Valor |
|---|---|---|---|
| `--background` | `#0b0d16` | `--foreground` | `#e8eaf6` |
| `--card` | `#141828` | `--card-foreground` | `#e8eaf6` |
| `--surface` | `#141828` | `--surface-container-low` | `#181c2e` |
| `--surface-container` | `#1d2238` | `--surface-container-high` | `#252b45` |
| `--primary` | `#a5b4fc` | `--primary-foreground` | `#141b4d` |
| `--primary-hover` | `#c7d2fe` | `--primary-soft` | `#1e2358` |
| `--primary-soft-foreground` | `#c7d2fe` | `--secondary` | `#818cf8` |
| `--secondary-foreground` | `#0b1020` | `--secondary-soft` | `#1e2358` |
| `--accent` | `#fbbf24` | `--accent-foreground` | `#2a1a00` |
| `--accent-soft` | `#3a2a05` | `--accent-soft-foreground` | `#fcd34d` |
| `--destructive` | `#ffb4ab` | `--destructive-foreground` | `#690005` |
| `--destructive-soft` | `#4a1010` | `--destructive-strong` | `#ffdad6` |
| `--success` | `#4edea3` | `--success-foreground` | `#6cf8bb` |
| `--success-soft` | `#063a29` | `--warning` | `#fbbf24` |
| `--warning-foreground` | `#fcd34d` | `--warning-soft` | `#3a2a05` |
| `--info` | `#93c5fd` | `--info-foreground` | `#bfdbfe` |
| `--info-soft` | `#0b2f5c` | `--muted` | `#1a1f33` |
| `--muted-foreground` | `#a5aec8` | `--border` | `#262c42` |
| `--outline` | `#8892ad` | `--outline-variant` | `#353d5a` |
| `--input` | `#353d5a` | `--ring` | `#a5b4fc` |
| `--ring-halo` | `rgb(165 180 252 / 0.18)` | `--overlay` | `rgb(3 5 12 / 0.7)` |

Reglas semánticas de estado (no negociables): PENDIENTE usa `warning-soft` + `warning-foreground`; EN_PROCESO usa `info-soft` + `info-foreground`; REALIZADO usa `success-soft` + `success-foreground`; destructivo `destructive-soft` + `destructive-strong`. Ámbar (`--accent`) solo para atención puntual; un solo acento de marca por pantalla.

Elevación (misma arquitectura que Vetia, tinte índigo): `--elevation-1` `0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px -1px rgba(15, 23, 42, 0.02)`; `--elevation-2` `0 10px 25px -5px rgba(55, 48, 163, 0.10), 0 8px 10px -6px rgba(15, 23, 42, 0.04)`; `--elevation-3` `0 25px 50px -12px rgba(15, 23, 42, 0.15)`; `--elevation-chip` `0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 1px -1px rgba(15, 23, 42, 0.04)`; `--elevation-segment` `0 2px 6px -2px rgba(55, 48, 163, 0.18), 0 1px 2px rgba(15, 23, 42, 0.06)`; `--elevation-halo` `0 0 0 3px var(--ring-halo)`. En `.dark` se redefinen con negros (`rgba(0,0,0,0.4/0.45/0.6)`). Alias: `--shadow-card: var(--elevation-1)`, `--shadow-overlay: var(--elevation-2)`, `--shadow-modal: var(--elevation-3)`, `--shadow-xs|sm|soft: var(--elevation-1)`, `--shadow-chip`, `--shadow-segment`, `--shadow-halo`.

Radios y tipografía: copiar exactamente la escala de Vetia (`--radius-sm 4px`, `md 10px`, `lg 16px`, `xl 16px`, `2xl 20px`; tokens `--text-display`…`--text-label-caps` con `--line-height`, `--letter-spacing`, `--font-weight`, y los `--text-fluid-*`). Familias: `--font-ui: 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif`; `--font-brand` igual; en `@theme inline` `--font-sans: var(--font-ui)`, `--font-display: var(--font-brand)`. **Sin** `fonts.googleapis.com` ni `fonts.gstatic.com`.

`@layer base` (adaptado de Vetia): `color-scheme: light` / `.dark { color-scheme: dark }`; `*` con `border-color: var(--border)`; `body` con `background-color`, halo radial tenue `color-mix(in oklab, var(--primary) 5%, transparent)`, `color`, `min-height: 100dvh`, antialiasing; inputs a 16px en `pointer: coarse`; `cursor: pointer` en botones habilitados; `:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }`; `::selection` con `--primary`/`--primary-foreground`. `@layer utilities` con `.fluid-container`, `.grid-fluid`, `.grid-fluid-sm`, `.modal-overlay(-out)`, `.modal-panel(-out)`, `.skeleton`, `.page-enter`, `.card-enter`, `.focus-halo`, `.surface-glow` (sin landing, sin print sheet, sin dictation). Keyframes `modal-overlay-*`, `modal-panel-*`, `modal-sheet-*`, `page-enter`, `skeleton-pulse`, `card-enter-in`. Bloque `@media (prefers-reduced-motion: reduce)` que anula todas esas animaciones y transiciones (`.tabs-indicator` incluido) y fija `opacity: 1; transform: none;`. Override de toasts sonner tipo `info` con tokens (copiar de Vetia usando `--info-soft`/`--info-foreground`).

`admin/src/lib/zod.ts`: copia de Vetia (`z.config({ jitless: true }); export { z };`). `admin/src/lib/cn.ts`: `clsx` + `twMerge`.

`admin/DESIGN.md`: pegar las dos tablas de paleta, escala tipográfica, radios, sombras, reglas de estado, foco/AA y una línea "Sin PWA en v1" (documento corto, en español).

- [ ] **Step 1: test de tokens (falla primero)**

`admin/test/tokens.test.mjs`:
```js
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
```

Run: `cd admin && npm test` → FAIL (css sin tokens, faltan `src/lib/zod.ts`/`cn.ts`).

- [ ] **Step 2: implementar** `index.css`, `lib/zod.ts`, `lib/cn.ts`, `DESIGN.md` según las tablas y reglas de arriba (no tocar los imports de fuente de `main.tsx`, ya existen de Task 1).
- [ ] **Step 3: verificar**

Run: `cd admin && npm test` → PASS. Run: `cd admin && npm run build` → PASS.
Run (Playwright MCP con `npm run dev`): `browser_navigate` `http://localhost:5173`; `browser_run_code_unsafe` lee `getComputedStyle(document.body).backgroundColor` → `rgb(247, 247, 251)`; agrega `document.documentElement.classList.add('dark')` y relee → `rgb(11, 13, 22)`; `document.fonts.check('600 16px "Plus Jakarta Sans"')` → `true`.

- [ ] **Step 4: commit** `git add admin && git commit -m "feat(admin): indigo/amber design tokens, Plus Jakarta Sans and base layer"`

---

### Task 3: Tipos, `lib` pura y tests (apiError, roles, labels, validation, format, date)

**Files:**
- Create: `admin/src/types/index.ts`, `admin/src/lib/apiError.ts`, `admin/src/lib/roles.ts`, `admin/src/lib/labels.ts`, `admin/src/lib/validation.ts`, `admin/src/lib/format.ts`, `admin/src/lib/date.ts`, `admin/test/apiError.test.mjs`, `admin/test/labels.test.mjs`, `admin/test/validation.test.mjs`, `admin/test/format.test.mjs`

**Interfaces:**
- Consumes: nada (módulos sin alias `@/`, sin React).
- Produces:
  - `types/index.ts`: `Role = 'ADMIN' | 'SUPPORT' | 'SE' | 'CIUDADANO'`; `EmployeeRole = 'ADMIN' | 'SUPPORT' | 'SE'`; `ComplaintStatus = 'PENDIENTE' | 'EN_PROCESO' | 'REALIZADO'`; `ApiResponse<T> { success; message; data?: T; meta?: PaginatedMeta }`; `PaginatedMeta { page; limit; total; totalPages }`; `AuthUser { id; name; lastname; ci; email; role; mustChangePassword }`; `AuthPayload { accessToken; refreshToken?: string; user: AuthUser }`; `ComplaintType { id; name; active?: boolean }`; `ComplaintListItem { id; description; status; type: { id; name }; createdBy: { id; name; lastname }; assignedTo: { id; name; lastname } | null; locationLat: number | null; locationLon: number | null; createdAt; updatedAt; responsesCount?: number }`; `ComplaintResponseItem { id?; response; createdBy: { id?: string; name; lastname }; createdAt }`; `ComplaintDetail extends ComplaintListItem { responses: ComplaintResponseItem[] }`; `ComplaintStats { total; porEstado: Record<ComplaintStatus, number>; sinAsignar; ultimas7Dias }`; `AdminUser { id; name; lastname; ci; email; role; isActive; mustChangePassword?; deletedAt: string | null; createdAt; updatedAt? }`; `SeWorkloadAgent { id; name; lastname; email; counts: Record<ComplaintStatus, number>; total: number }`; `ComplaintListParams { page?; limit?; status?; typeId?; assignedToId?; q?; from?; to?; sort?; order? }`; `UserListParams { page?; limit?; q?; role?; isActive?; deleted? }`.
  - `apiError.ts`: `ApiFieldError { field; message }`, `getErrorMessage(err): string`, `getFieldErrors(err): ApiFieldError[]`, `getErrorCode(err): string | null`, `getErrorDetails<T>(err): T | null`, `OPEN_COMPLAINTS_CODE = 'USER_HAS_OPEN_COMPLAINTS'`, `PASSWORD_CHANGE_REQUIRED_CODE = 'PASSWORD_CHANGE_REQUIRED'`.
  - `roles.ts`: `homePathForRole(role?: Role | null): string` (ADMIN/SUPPORT → `'/dashboard'`, SE → `'/my-complaints'`, resto `'/dashboard'`), `canManageComplaints(role)` (ADMIN o SUPPORT), `isSe(role)`, `isAdminRole(role)`.
  - `labels.ts`: `ROLE_LABELS: Record<Role, string>` (ADMIN 'Administrador', SUPPORT 'Soporte', SE 'Agente SE', CIUDADANO 'Ciudadano'), `STATUS_LABELS: Record<ComplaintStatus, string>` (PENDIENTE 'Pendiente', EN_PROCESO 'En proceso', REALIZADO 'Realizado'), `STATUS_ORDER: ComplaintStatus[]`, `EMPLOYEE_ROLE_OPTIONS: { value: EmployeeRole; label: string }[]`, `statusBadgeTone(status): 'warning' | 'info' | 'success'`, `roleLabel(role?: string | null): string`, `statusLabel(status?: string | null): string`.
  - `validation.ts`: `PASSWORD_MIN_LENGTH = 8`, `PASSWORD_POLICY_MESSAGE = 'Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo'`, `PASSWORD_REGEX`, `getPasswordChecks(password): { length; upper; lower; number; symbol }`, `isPasswordValid(password): boolean`, `generateInitialPassword(): string` (16 caracteres, garantiza una de cada clase, usa `crypto.getRandomValues`), `CI_REGEX = /^\\d{5,10}$/`, `isValidCi(ci): boolean`, `EMAIL_REGEX`.
  - `format.ts`: `truncate(text, max): string` (agrega `…`), `fullName(person?: { name?; lastname? } | null): string` (`'—'` si falta), `initials(name?: string): string`.
  - `date.ts`: `formatDate(iso?: string | null): string` (es-MX, día 2 dígitos + mes abreviado + año), `formatDateTime(iso?): string`, `toDateInputValue(iso?): string` (`yyyy-mm-dd`).

Mensajes fijados de `getErrorMessage`: 429 → mensaje legible del API o `'Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.'`; 5xx → `'Algo falló en el servidor. Inténtalo de nuevo en unos segundos.'`; 401 → mensaje legible o `'Credenciales inválidas.'`; 403 → `'No tienes permiso para hacer esta acción.'`; 404 → `'No encontramos lo que buscabas.'`; sin respuesta → `'No se pudo conectar con el servidor. Revisa tu conexión.'`; resto con respuesta → mensaje legible o `'No pudimos completar la operación. Inténtalo de nuevo.'`. `TECHNICAL_PATTERN = /(Exception|Too Many Requests|ECONNREFUSED|ENOTFOUND|Network Error)/i` descarta mensajes técnicos. Lee `error.message` del envelope y cae a `data.message`.

- [ ] **Step 1: tests que fallan**
  - `test/apiError.test.mjs`: envelope `{ success:false, message:'Solo personal autorizado', error:{ code:'FORBIDDEN' } }` (status 403) → `getErrorMessage` devuelve `'Solo personal autorizado'` y `getErrorCode` `'FORBIDDEN'`; 500 con `'TypeError: x is not a function'` → mensaje genérico de servidor; 429 `'ThrottlerException: Too Many Requests'` → fallback 429; error sin `response` → mensaje de conexión; `{ error: { fields: [{ field:'email', message:'Email inválido', code:'isEmail' }] } }` → `getFieldErrors` devuelve el array; `getErrorDetails({ error:{ code: OPEN_COMPLAINTS_CODE, details:{ count: 3 } } })` → `{ count: 3 }`.
  - `test/labels.test.mjs`: 4 labels de rol y 3 de estado; `statusBadgeTone('PENDIENTE') === 'warning'`, `'EN_PROCESO' → 'info'`, `'REALIZADO' → 'success'`; `homePathForRole('SE') === '/my-complaints'`, `'ADMIN'` y `'SUPPORT'` → `'/dashboard'`; `roleLabel(null) === '—'`.
  - `test/validation.test.mjs`: `isPasswordValid('Admin12345!')` true; `'admin12345!'`, `'Admin12345'`, `'Admin1!'` false; `getPasswordChecks` marca cada requisito; `generateInitialPassword()` cumple `PASSWORD_REGEX` en 200 iteraciones y mide 16; `isValidCi('12345678')` true, `'123'`, `'12.345.678'`, `'12345678901'` false.
  - `test/format.test.mjs`: `truncate('abcdefghij', 5) === 'abcde…'`; `truncate('abc', 5) === 'abc'`; `fullName({ name:'Ana', lastname:'Pérez' }) === 'Ana Pérez'`; `fullName(null) === '—'`; `initials('ana pérez') === 'AP'`; `formatDate('2026-12-30T12:00:00.000Z')` incluye `'2026'`.

Run: `cd admin && npm test` → FAIL (`ERR_MODULE_NOT_FOUND` para `../src/lib/apiError.ts`).

- [ ] **Step 2: implementar** los 7 archivos. Reglas: sin `enum`, sin `@/` en `src/lib` ni en `types`, `import type` donde aplique.
- [ ] **Step 3: verificar** `cd admin && npm test` → PASS; `npx tsc -b --noEmit` → limpio.
- [ ] **Step 4: commit** `git add admin && git commit -m "feat(admin): domain types and pure libs with node tests"`

---

### Task 4: Cliente API, auth store y bootstrap de sesión

**Files:**
- Create: `admin/src/api/client.ts`, `admin/src/api/auth.ts`, `admin/src/stores/auth.store.ts`, `admin/src/lib/session.ts`, `admin/test/session-contract.test.mjs`

**Interfaces:**
- Consumes: `types/index.ts`, `lib/apiError.ts`, `lib/roles.ts`.
- Produces:
  - `apiClient` (default export de `api/client.ts`): axios `baseURL: import.meta.env.VITE_API_URL || '/api/v1'`, `headers: { 'Content-Type': 'application/json' }`, `withCredentials: true`; augmentación de módulo `axios` con `silentError?: boolean` en `AxiosRequestConfig`; `refreshAccessToken(): Promise<string>` export nombrado.
  - `useAuthStore`: `{ user: AuthUser | null; accessToken: string | null; isAuthenticated: boolean; hasHydrated: boolean; isBootstrapping: boolean; setAuth(user, accessToken); setTokens(accessToken); setUser(user); setBootstrapping(v); clearSession(); logout() }`. Persist key `ql-auth`, versión 1, `partialize: (state) => ({ user: state.user })`. `logout()`: `clearSession()` + `window.location.replace('/login')`.
  - `lib/session.ts`: `bootstrapSession(): Promise<void>`, `startSessionKeepAlive(): void` (intervalo 10 min; solo refresca si `isAuthenticated`).
  - `api/auth.ts`: `login(input: { identifier; password }): Promise<AuthPayload>` (añade `client: 'admin'`), `refresh(): Promise<AuthPayload>`, `logout(): Promise<void>`, `getMe(): Promise<AuthUser>`, `updateMe(input: { name; lastname; email }): Promise<AuthUser>`, `changePassword(input: { currentPassword; newPassword }): Promise<AuthPayload>` (backend revoca refresh tokens y devuelve sesión nueva; la cookie `ql_rt` viene seteada en la respuesta), `forgotPassword(email: string): Promise<void>`, `verifyResetCode(input: { email; code }): Promise<{ resetToken: string }>`, `resetPassword(input: { token; newPassword }): Promise<void>`. Todas desenvuelven `res.data.data`.

Comportamiento fijado de `client.ts`:
- Request interceptor: si `useAuthStore.getState().accessToken` existe, `config.headers.Authorization = \`Bearer ${token}\``.
- Response error, en orden: (a) `axios.isCancel(error) || error.code === 'ERR_CANCELED'` → rechazar sin toast; (b) 401 y `!originalRequest._retry` y url **no** matchea `/(login|refresh|forgot-password|verify-reset-code|reset-password)$` → `_retry = true`, `await refreshAccessToken()` (single-flight vía `refreshPromise`), reintentar `apiClient(originalRequest)`; si el refresh falla: `clearSession()`, `toast.error('Sesión expirada, inicia sesión nuevamente')`, `window.location.replace('/login')` si no está ya en `/login`, rechazar; (c) url de `/auth/(login|refresh)$` → rechazar sin toast; (d) `error.config?.silentError` → rechazar sin toast; (e) `getErrorCode(error) === PASSWORD_CHANGE_REQUIRED_CODE` → rechazar sin toast; (f) resto: `toast.error(getErrorMessage(error))` y rechazar.
- `refreshAccessToken` usa `axios.post(\`${apiClient.defaults.baseURL}/auth/refresh\`, {}, { withCredentials: true })`, toma `{ accessToken, user }` de `data.data`, llama `setAuth(user, accessToken)` si `user` viene, si no `setTokens(accessToken)`, y limpia `refreshPromise` en `finally`. Nunca guarda ni imprime `refreshToken`.
- `session.ts`: `bootstrapSession` es idempotente (`bootstrapPromise`); si ya hay `accessToken`, solo `setBootstrapping(false)`; si no, intenta `refreshAccessToken()` **aunque no haya `user` persistido** (spec §8: "GET /auth/refresh al cargar si no hay access token") y ante error `clearSession()`; en `finally` `setBootstrapping(false)`. No bloquea el render (el gate vive en `ProtectedRoute`, Task 8).

- [ ] **Step 1: test de contrato (falla primero)**

`admin/test/session-contract.test.mjs` (lea el código fuente como texto; guarda de regresión de seguridad):
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('client: withCredentials, Bearer en memoria, refresh single-flight, retry una vez, silentError', () => {
  const c = read('api/client.ts');
  assert.match(c, /withCredentials: true/);
  assert.match(c, /Authorization = `Bearer \$\{token\}`/);
  assert.match(c, /refreshPromise/);
  assert.match(c, /_retry/);
  assert.match(c, /login\|refresh\)\$/);
  assert.match(c, /silentError/);
  assert.match(c, /Sesión expirada, inicia sesión nuevamente/);
});

test('auth store: accessToken no se persiste; solo user', () => {
  const s = read('stores/auth.store.ts');
  assert.match(s, /partialize: \(state\)\s*=>\s*\(\{\s*user: state.user\s*\}\)/);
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
```

Run: `cd admin && npm test` → FAIL (`ENOENT` en `../src/api/client.ts`).

- [ ] **Step 2: implementar** los 4 módulos según lo fijado (base Vetia `src/api/client.ts`, `src/stores/auth.store.ts`, `src/lib/session.ts`; quitar clínica/planes/push y referenciar la cookie `ql_rt` en comentarios).
- [ ] **Step 3: verificar** `cd admin && npm test` → PASS; `npx tsc -b --noEmit` → limpio.
- [ ] **Step 4: commit** `git add admin && git commit -m "feat(admin): api client with single-flight refresh, auth store and session bootstrap"`

---

### Task 5: Primitivos UI A + guarda de tokens

**Files:**
- Create: `admin/src/components/ui/Button.tsx`, `Card.tsx`, `Input.tsx`, `Label.tsx`, `FormField.tsx`, `Select.tsx`, `Textarea.tsx`, `PasswordInput.tsx`, `Badge.tsx`, `admin/test/no-hex.test.mjs`, `admin/test/ui-exports.test.mjs`

**Interfaces:**
- Consumes: `@/lib/cn`, tokens de Task 2.
- Produces (exactos y estables para el resto del plan): `Button` (`forwardRef`; props: `variant?: 'primary'|'secondary'|'soft'|'ghost'|'destructive'|'outline'`, `size?: 'sm'|'md'|'lg'|'icon'|'icon-sm'`, `isLoading?: boolean`, `leftIcon?`, `rightIcon?`; `aria-busy` con `isLoading`, spinner `Loader2` `animate-spin motion-reduce:animate-none`; alturas 36/42/48, mínimo 44 px táctil); `Card`, `CardHeader`, `CardTitle`, `CardContent`, `CardEyebrow` (radio `lg`, hairline `border-border`, `shadow-card`); `Input` (exporta `fieldBase`, prop extra `error?: boolean` → `border-destructive`), `Textarea` (igual), `Select` (`forwardRef<HTMLSelectElement>`, `error?: boolean`), `Label` (`forwardRef<HTMLLabelElement>`), `PasswordInput` (`Input` + botón ojo `Eye`/`EyeOff`, `aria-label` "Mostrar contraseña"/"Ocultar contraseña", `aria-pressed`, target 44 px), `FormField { label?; required?; error?; hint?; className?; children }` (`useId` + `cloneElement`, `aria-describedby`/`aria-invalid`, asterisco con `sr-only` "(requerido)"), `Badge { tone?: 'neutral'|'primary'|'success'|'warning'|'danger'|'info'; children }` (pill `text-label-md`, fondo `*-soft` + texto `*foreground`).
- Estados obligatorios de controles: default, hover, active, focus-visible (outline 2 px `ring`), disabled (opacity 50, sin pointer events), error.

- [ ] **Step 1: guardas que fallan**

`admin/test/no-hex.test.mjs`:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('../src', import.meta.url).pathname;
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const RGB = /rgba?\(/;
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|ts)$/.test(name) ? [p] : [];
  });
}
test('ningún color crudo en .tsx/.ts de src', () => {
  const offenders = [];
  for (const file of walk(ROOT)) {
    const src = readFileSync(file, 'utf8');
    for (const line of src.split('\n')) {
      if (HEX.test(line) || RGB.test(line)) offenders.push(`${file.replace(ROOT, 'src')}: ${line.trim()}`);
    }
  }
  assert.deepEqual(offenders, []);
});
```

`admin/test/ui-exports.test.mjs`: lista `{ archivo: [nombres] }` y para cada nombre afirma `new RegExp(\`export (function|const) ${name}\\b\`)`. Lista de esta tarea: Button; Card, CardHeader, CardTitle, CardContent, CardEyebrow; Input; Label; FormField; Select; Textarea; PasswordInput; Badge.

Run: `cd admin && npm test` → FAIL (faltan archivos/exports; la guarda de hex falla si aparece un color crudo).

- [ ] **Step 2: implementar** los 9 componentes con base en Vetia `src/components/ui/*` (sin `AuthImage`, `RifInput`, `Breadcrumbs`, `Dictation`, `FileUpload`).
- [ ] **Step 3: verificar** `cd admin && npm test` → PASS; `npx tsc -b --noEmit` y `npm run lint` → limpios.
- [ ] **Step 4: commit** `git add admin && git commit -m "feat(admin): UI primitives A with token-only guard test"`

---

### Task 6: Primitivos UI B (Modal, Table, Tabs, PageHeader, StatCard, FilterChip, SegmentedControl)

**Files:**
- Create: `admin/src/components/ui/Modal.tsx`, `Table.tsx`, `Tabs.tsx`, `PageHeader.tsx`, `StatCard.tsx`, `FilterChip.tsx`, `SegmentedControl.tsx`; Modify: `admin/test/ui-exports.test.mjs`

**Interfaces:**
- Consumes: `Button`, `cn`, tokens.
- Produces: `Modal { open; onClose; title?; description?; icon?; iconTone?: 'primary'|'danger'|'warning'|'info'|'success'; size?: 'sm'|'md'|'lg'|'full'; children; footer?; footerHint?; submitOnModifier?; initialFocusRef?; dismissible?: boolean }` (portal, foco atrapado, Escape, retorno de foco, `role="dialog"` + `aria-modal` + `aria-labelledby`, hoja inferior en móvil, animaciones `modal-*`; con `dismissible={false}` Escape/overlay/X no cierran — lo usa el cambio de contraseña forzado); `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell` (contenedor `overflow-x-auto`, `min-w-[560px]`, cabecera `text-label-caps`); `Tabs { tabs: { id; label; count? }[]; active; onChange; ariaLabel? }`; `SegmentedControl { options: { value; label }[]; value; onChange; ariaLabel }`; `FilterChip` (`active`, `onClick`, children, extiende props de `button`, `aria-pressed`, radio pill); `PageHeader { title; description?; actions?; eyebrow? }` (`h1`); `StatCard { label; value: number | string; icon?: LucideIcon; tone?: 'primary'|'amber'|'rose'|'cyan'; hint?; isLoading?; to?: string }` (cifra `tabular-nums`, `Link` si `to`).

- [ ] **Step 1:** ampliar `ui-exports.test.mjs` con Modal, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Tabs, PageHeader, StatCard, FilterChip, SegmentedControl. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar (base Vetia).
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): modal, table, tabs and stat primitives"`

---

### Task 7: Compuestos compartidos + hooks

**Files:**
- Create: `admin/src/components/shared/ConfirmModal.tsx`, `EmptyState.tsx`, `ErrorState.tsx`, `LoadingState.tsx`, `Skeleton.tsx`, `Pagination.tsx`, `FilterBar.tsx`, `RowActionsMenu.tsx`, `RouteFallback.tsx`, `admin/src/hooks/useDebouncedValue.ts`, `admin/src/hooks/usePagination.ts`; Modify: `admin/test/ui-exports.test.mjs`

**Interfaces:**
- Consumes: `@/components/ui/*`.
- Produces: `ConfirmModal { open; title; message; confirmLabel?; onConfirm; onCancel; loading?; tone?: 'danger'|'primary' }` (Vetia tal cual); `EmptyState { title?; description?; icon?; action?; className? }` (defaults "No hay datos" / "No se encontraron registros"); `ErrorState { title?; message?; onRetry? }` (`role="alert"`, botón "Reintentar"); `LoadingState` (`aria-busy`, skeletons); `Skeleton`; `RouteFallback` (tarjeta de login); `Pagination { page; totalPages; total; onPageChange; summary?; pageSize?; pageSizeOptions?; onPageSizeChange? }` (textos "Anterior"/"Siguiente"/"Página N"); `FilterBar { search?; filters?; trailing?; className? }`; `SearchField { id; value; onChange; placeholder; label; className? }` (`role="search"`, label `sr-only`, botón "Limpiar búsqueda"); `FilterCount` (`aria-live="polite"`); `RowActionsMenu { label; actions: RowAction[]; className? }` con `RowAction { id; label; icon?; onSelect; tone?: 'default'|'danger'; disabled? }`; `useDebouncedValue<T>(value, delay = 250): T`; `usePagination(initialLimit = 20)` → `{ page, limit, params, handlePageChange, setPage }` (`params` = `?page=&limit=`; scroll solo sin reduced-motion). `FilterBar` **no** exporta `FilterChip` (vive en `ui/FilterChip`).

- [ ] **Step 1:** ampliar `ui-exports.test.mjs` con esta lista. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar (base Vetia, copy LATAM).
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): shared page composites and hooks"`

---

### Task 8: Tema, router, layouts y rutas por rol

**Files:**
- Create: `admin/src/stores/theme.store.ts`, `admin/src/lib/complaints.ts`, `admin/src/components/layout/nav-config.ts`, `ProtectedRoute.tsx`, `MainLayout.tsx`, `Sidebar.tsx`, `Header.tsx`, `ThemeToggle.tsx`, `admin/src/pages/NotFoundPage.tsx`, `admin/test/routing.test.mjs`; Modify: `admin/src/App.tsx`, `admin/src/main.tsx`

**Interfaces:**
- Consumes: `useAuthStore`, `bootstrapSession`, `startSessionKeepAlive`, `homePathForRole`, primitivos y compuestos, `authApi`.
- Produces:
  - `theme.store.ts`: `ThemeMode = 'light' | 'dark' | 'system'`; persist key `ql-theme`; `useThemeStore { mode; setMode }`; aplica `dark` al importar y escucha `matchMedia` en `system` (copia de Vetia).
  - `lib/complaints.ts` (puro): `allowedStatusTransitions(status, role, isAssignedSe): ComplaintStatus[]` (ADMIN: estados distintos al actual; SE asignado: PENDIENTE→[EN_PROCESO], EN_PROCESO→[REALIZADO], REALIZADO→[]; resto []); `canRespond(status, role, isAssignedSe): boolean` (ADMIN siempre; SE asignado siempre); `canUnassign(status): boolean` (PENDIENTE o EN_PROCESO); `buildComplaintsQuery(params: ComplaintListParams): string` (omite vacíos, `q` con trim).
  - `nav-config.ts`: `NavItem { to; label; icon: LucideIcon }`, `NavSection { title; items }`, `getNavSections(role?: Role | null): NavSection[]`, `PAGE_TITLES`, `getPageTitle(pathname, role?)`. ADMIN → "General": Dashboard (`/dashboard`, `LayoutDashboard`), Quejas (`/complaints`, `ClipboardList`), Tipos de queja (`/complaint-types`, `Tags`); "Administración": Usuarios (`/users`, `Users`), Mi perfil (`/profile`, `UserRound`). SUPPORT → "General": Dashboard, Quejas, Mi perfil. SE → "General": Mis quejas (`/my-complaints`, `ClipboardList`), Mi perfil.
  - `ProtectedRoute { children; roles?: Role[] }`: si `!hasHydrated || isBootstrapping` → `<LoadingState/>` (no redirige; "sin bootstrap bloqueante" del spec); si `!isAuthenticated` → `<Navigate to="/login" replace state={{ from: location.pathname }} />`; si `user.mustChangePassword` y `location.pathname !== '/profile'` → `<Navigate to="/profile" replace />`; si `roles && !roles.includes(user.role)` → `<Navigate to={homePathForRole(user.role)} replace />`; si no, children.
  - `MainLayout`: `Sidebar open onClose` + `Header onOpenMenu` + `<main data-scroll-region className="surface-glow flex-1 overflow-y-auto px-4 pb-8 pt-5 sm:px-6 lg:px-8">` con `div.page-enter` y `<Suspense fallback={<LoadingState/>}><Outlet/></Suspense>`. Sin bottom nav, sin command palette, sin barras de sede.
  - `Sidebar`: rail colapsable (`localStorage 'ql-sidebar-collapsed'`), overlay móvil, `NavLink`, marca **textual** "Línea de Quejas" con icono `Megaphone` (nunca solo icono) y subtítulo "Panel administrativo", pie con iniciales + nombre + rol. Si `user.mustChangePassword`, solo muestra "Mi perfil". Base estructural Vetia sin `AuthImage`/planes/sede.
  - `Header`: botón `☰` móvil (`aria-label="Abrir menú"`), `getPageTitle`, `ThemeToggle`, menú de cuenta (`role="menu"`, `aria-haspopup`): nombre, email, badge de rol, "Mi perfil" → `/profile`, "Cambiar contraseña" → abre `ChangePasswordModal` (Task 9; hasta entonces navega a `/profile`), "Cerrar sesión" → `try { await authApi.logout() } catch {} finally { logout() }`.
  - `ThemeToggle`: cicla `light → dark → system`, iconos `Sun`/`Moon`/`Monitor`, `aria-label` y `title` con el modo actual.
  - `App.tsx`: `QueryClient` con `{ queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } }`; `Toaster` (`position="bottom-right"`, `richColors`, `closeButton`, `duration={5000}`); `BrowserRouter` + `ScrollToTop` + `SessionRedirect` (autenticado en `/login` o `/` → `homePathForRole`; `mustChangePassword` → `/profile`); `useEffect` → `void bootstrapSession().then(() => startSessionKeepAlive())`; rutas lazy con `Suspense fallback={<RouteFallback/>}`: `/login` (eager), shell `<ProtectedRoute><MainLayout/></ProtectedRoute>` con `/dashboard` (todos), `/complaints` (ADMIN, SUPPORT), `/complaints/:id` (ADMIN, SUPPORT, SE), `/my-complaints` (SE), `/users` (ADMIN), `/complaint-types` (ADMIN), `/profile` (todos); `*` → `NotFoundPage`; `/` → redirección por rol o `/login`. Hasta Tasks 9–15 las páginas del shell son stubs triviales (`export function XPage() { return null; }`) que cada tarea reemplaza.
  - `NotFoundPage`: `PageHeader title="Página no encontrada"` + "La dirección que buscas no existe o cambió de lugar." + botón "Volver al inicio" a `homePathForRole(user?.role)` (o `/login`).

- [ ] **Step 1: test que falla** (`admin/test/routing.test.mjs`): `allowedStatusTransitions('PENDIENTE','SE',true)` → `['EN_PROCESO']`; `('EN_PROCESO','SE',true)` → `['REALIZADO']`; `('PENDIENTE','SE',false)` → `[]`; `('REALIZADO','ADMIN',false)` contiene `'PENDIENTE'` y `'EN_PROCESO'` y no `'REALIZADO'`; `canUnassign('REALIZADO') === false`; `buildComplaintsQuery({ page: 2, limit: 20, status: 'PENDIENTE', q: '  luz ' })` → `'?page=2&limit=20&status=PENDIENTE&q=luz'`. Lectura de fuente: `theme.store.ts` contiene `'ql-theme'`; `ProtectedRoute.tsx` contiene `mustChangePassword` y `'/profile'`; `App.tsx` contiene `BrowserRouter`, `lazy(`, `'/my-complaints'`, `'/complaint-types'`, `'/users'`. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar los archivos; reemplazar `App.tsx` y ajustar `main.tsx`.
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`.
  Playwright MCP: `browser_navigate` `http://localhost:5173/dashboard` sin sesión → URL termina en `/login`; `browser_resize` 360×800 → `document.documentElement.scrollWidth <= window.innerWidth`; `browser_emulate_media({ reducedMotion: 'reduce' })` → `getComputedStyle(document.querySelector('.page-enter')).animationName === 'none'`.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): router, role-protected shell, sidebar/header and theme store"`

---

### Task 9: LoginPage + diálogo de recuperación + cambio forzado

**Files:**
- Create: `admin/src/pages/login/LoginPage.tsx`, `admin/src/components/auth/ForgotPasswordDialog.tsx`, `admin/src/components/auth/ChangePasswordModal.tsx`, `admin/test/login.test.mjs`

**Interfaces:**
- Consumes: `authApi.login/forgotPassword/verifyResetCode/resetPassword/changePassword`, `useAuthStore.setAuth/setUser`, `homePathForRole`, `Modal`, `FormField`, `PasswordInput`, `getPasswordChecks`, `PASSWORD_POLICY_MESSAGE`, `getErrorMessage`, `getFieldErrors`.
- Produces: `LoginPage`, `ForgotPasswordDialog { open; onClose }`, `ChangePasswordModal { open; forced?: boolean; onClose: () => void; onSuccess?: () => void }`.

Fijado:
- `LoginPage`: `h1` "Inicia sesión", subtítulo "Panel administrativo de Línea de Quejas", marca con `Megaphone` + "Línea de Quejas". Campos `identifier` (label "Correo o CI", `autoComplete="username"`, `type="text"`) y `password` (label "Contraseña", `PasswordInput`, `autoComplete="current-password"`). zod (`@/lib/zod`): `identifier` mín. 3 `'Ingresa tu correo o CI'`; `password` mín. 1 `'Ingresa tu contraseña'`. Submit `authApi.login({ identifier, password })` (el api añade `client: 'admin'`), `setAuth(user, accessToken)` (ignora `refreshToken`); si `user.mustChangePassword` → `/profile`, si no `navigate(homePathForRole(user.role), { replace: true })`. Error del API **inline** `role="alert"` con `getErrorMessage` (un CIUDADANO ve "Solo personal autorizado"); `getFieldErrors` por campo. Botón con `isLoading` y texto "Entrando…". Botón "¿Olvidaste tu contraseña?" abre el diálogo. Sin registro.
- `ForgotPasswordDialog`: `step: 'email' | 'code'`. `email`: campo email (`type="email"`, `autoComplete="email"`), botón "Enviar código"; llama `authApi.forgotPassword(email)` y **siempre** (salvo error de red/429, que se muestran inline) pasa a `code` con el aviso neutral `'Si el correo está registrado, recibirás un código de recuperación.'` (`role="status"`). `code`: campos `code` ("Código de verificación", 6 dígitos, `inputMode="numeric"`, `autoComplete="one-time-code"`, `maxLength={6}`), `newPassword` ("Nueva contraseña"), `confirmPassword` ("Confirmar contraseña"); valida coincidencia ("Las contraseñas no coinciden") y política (`PASSWORD_POLICY_MESSAGE`); al enviar `verifyResetCode({ email, code })` → `resetPassword({ token: resetToken, newPassword })`; toast "Contraseña actualizada. Ya puedes iniciar sesión." y cierra. No revela existencia del correo.
- `ChangePasswordModal`: `currentPassword` ("Contraseña actual"), `newPassword` ("Nueva contraseña"), `confirmPassword` ("Confirmar nueva contraseña"); checklist de `getPasswordChecks` (icono `Check`/`X` **y** texto, nunca solo color); `submitOnModifier`; `authApi.changePassword`; éxito → `setAuth(session.user, session.accessToken)` (ignora `refreshToken`; la cookie ya viaja en la respuesta), toast "Contraseña actualizada correctamente" + `onSuccess`; 401/`INVALID_CREDENTIALS` → inline "La contraseña actual no es correcta.". Con `forced`: `Modal dismissible={false}`, sin Cancelar ni X, título "Cambia tu contraseña", descripción "Por seguridad, define una contraseña nueva antes de continuar."; al éxito `navigate(homePathForRole(session.user.role), { replace: true })`.

- [ ] **Step 1: test (falla)** `test/login.test.mjs`: `LoginPage.tsx` contiene `'Inicia sesión'`, `'Correo o CI'`, `homePathForRole`, `'¿Olvidaste tu contraseña?'`; `ForgotPasswordDialog.tsx` contiene `'Si el correo está registrado, recibirás un código de recuperación.'`, `forgotPassword`, `verifyResetCode`, `resetPassword`; `ChangePasswordModal.tsx` contiene `'Contraseña actual'`, `dismissible={false}`, `'La contraseña actual no es correcta.'`. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar los 3 archivos; conectar `LoginPage` real en `App.tsx`.
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`.
  Playwright MCP (backend local con semilla): `/login` con `admin@quejas.local / Admin12345!` → `/dashboard`; recargar → sigue la sesión; `ciudadano@quejas.local / Ciudadano12345!` → queda en `/login` con "Solo personal autorizado"; "¿Olvidaste tu contraseña?" con correo inexistente → aviso neutral y paso de código; `browser_console_messages` sin tokens ni `console.error`.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): login page, password recovery dialog and forced password change"`

---

### Task 10: DashboardPage

**Files:**
- Create: `admin/src/api/complaints.ts`, `admin/src/pages/dashboard/DashboardPage.tsx`, `admin/test/dashboard.test.mjs`

**Interfaces:**
- Consumes: `apiClient`, `ComplaintStats`, `ComplaintListItem`, `StatCard`, `PageHeader`, `EmptyState`, `ErrorState`, `LoadingState`, `formatDate`, `statusBadgeTone`/`statusLabel`, `fullName`.
- Produces: `api/complaints.ts`: `getComplaintStats(): Promise<ComplaintStats>` (`GET /complaints/stats`), `listComplaints(params: ComplaintListParams): Promise<{ data: ComplaintListItem[]; meta: PaginatedMeta }>` (`GET /complaints`), `listAssignedComplaints(params: Pick<ComplaintListParams,'page'|'limit'|'status'|'q'|'sort'|'order'>)` (`GET /complaints/assigned`), `getComplaintTypes(includeInactive = false)` (`GET /complaints/types`, añade `includeInactive=true` solo si aplica), `createComplaintType(name)`, `updateComplaintType(id, input: { name?; active? })`, `deleteComplaintType(id)`, `getComplaint(id)` (`GET /complaints/:id`), `assignComplaint(id, assignedToId)` (`PATCH /complaints/:id/assign { assignedToId }`), `unassignComplaint(id)` (`PATCH /complaints/:id/unassign`, sin body), `updateComplaintStatus(id, status)` (`PATCH /complaints/:id/status { status }`), `addComplaintResponse(id, response)` (`POST /complaints/:id/responses { response }`), `deleteComplaint(id)` (`DELETE /complaints/:id`). Todas desenvuelven `data.data` (y `meta`) del envelope. `DashboardPage`.
- Query `['complaints','stats']` con `refetchInterval: 30_000`, `placeholderData: keepPreviousData` en listas.

Fijado:
- 4 `StatCard`: "Total" (`stats.total`), "Pendientes" (`stats.porEstado.PENDIENTE`, `tone="amber"`), "En proceso" (`stats.porEstado.EN_PROCESO`, `tone="cyan"`), "Realizadas" (`stats.porEstado.REALIZADO`, `tone="primary"`). Quinto: ADMIN/SUPPORT "Sin asignar" (`stats.sinAsignar`, `tone="rose"`, `to="/complaints"`); SE "Mis asignadas" (`stats.total`, `to="/my-complaints"`). `hint` opcional: `Últimos 7 días: ${stats.ultimas7Dias}`.
- "Últimas quejas": `listComplaints({ page: 1, limit: 5, sort: 'createdAt', order: 'desc' })` para ADMIN/SUPPORT; para SE `listAssignedComplaints(...)` (el SE no puede llamar `GET /complaints`). Query `['complaints','latest',role]` con `refetchInterval: 30_000`. Cada fila: enlace `/complaints/:id`, tipo, Badge de estado, `fullName(createdBy)`, `formatDate(createdAt)`.
- Estados: `isLoading` → skeletons (`StatCard isLoading` + `LoadingState`); `isError` → `ErrorState` con `onRetry={refetch}`; lista vacía → `EmptyState title="Aún no hay quejas"` `description="Cuando un ciudadano registre una queja, aparecerá aquí."`.
- Grid `grid-fluid` (1 columna a 360, ≥2 a 768, hasta 5 a 1280). Sin librerías de gráficas.

- [ ] **Step 1: test (falla)** `test/dashboard.test.mjs`: `api/complaints.ts` contiene `'/complaints/stats'`, `'/complaints'`, `'/complaints/assigned'`, ```/complaints/${id}```, `/assign`, `/unassign`, `/status`, `/responses`; `DashboardPage.tsx` contiene `refetchInterval: 30_000`, `listAssignedComplaints`, `'Sin asignar'`, `'Mis asignadas'`, y no importa `recharts` ni `chart.js`. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar; reemplazar stub de `DashboardPage` en `App.tsx`.
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`.
  Playwright MCP: admin → `/dashboard` con 5 tarjetas numéricas; SE (`se@quejas.local / Agente12345!`) aterriza en `/my-complaints` y su sidebar muestra "Dashboard", "Mis quejas", "Mi perfil"; sin 403 de `/complaints` en la red.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): dashboard with stats and latest complaints"`

---

### Task 11: ComplaintsPage (bandeja y "Mis quejas") + modal de asignación

**Files:**
- Create: `admin/src/pages/complaints/ComplaintsPage.tsx`, `admin/src/components/complaints/AssignModal.tsx`, `admin/src/api/users.ts`, `admin/test/complaints-page.test.mjs`; Modify: `admin/src/App.tsx`

**Interfaces:**
- Consumes: `apiClient`, `buildComplaintsQuery`, `useDebouncedValue`, `usePagination`, `FilterBar`, `SearchField`, `FilterCount`, `ui/FilterChip`, `Pagination`, `Table*`, `RowActionsMenu`, `Modal`, `ConfirmModal`, `Badge`, `EmptyState`, `ErrorState`, `LoadingState`, `PageHeader`, `SeWorkloadAgent`.
- Produces: `api/users.ts`: `getSeWorkload(): Promise<SeWorkloadAgent[]>` (`GET /users/se/workload`); `ComplaintsPage { mode: 'all' | 'assigned' }`; `AssignModal { open; complaint: { id; assignedTo?: { id; name; lastname } | null } | null; onClose; onAssigned }`.

Fijado:
- `mode="all"` (ADMIN/SUPPORT): `listComplaints`; filtros `q` (debounce 250, placeholder "Buscar por descripción"), `status` ("Todos los estados" + 3), `typeId` ("Todos los tipos", de `getComplaintTypes(true)`), `assignedToId` ("Todos los asignados", de `getSeWorkload`, inicial desde `useSearchParams().get('assignedToId')` para el enlace desde Usuarios). Chips rápidos con conteo de `getComplaintStats`: "Todas {total}", "Pendientes", "En proceso", "Realizadas"; activar chip fija `status` y el select lo refleja. `page` vuelve a 1 al cambiar filtro.
- `mode="assigned"` (SE): `listAssignedComplaints`; filtros `q` y `status`; sin chips, sin asignar/desasignar/eliminar.
- Desktop (`hidden md:block`): `Table` con "Descripción" (`truncate(description, 60)`), "Tipo", "Ciudadano" (`fullName(createdBy)`), "Estado" (Badge), "Asignado a" (`fullName(assignedTo)` o "Sin asignar"), "Fecha" (`formatDate(createdAt)`), acciones. Móvil (`md:hidden`): `Card` por queja con Badge, tipo, descripción truncada, ciudadano, fecha y `RowActionsMenu`; enlace "Ver" con área ≥44 px (la tarjeta no es clickeable).
- Acciones de fila: "Ver" → `/complaints/:id`; "Asignar" (solo `mode="all"`, deshabilitada si `REALIZADO`) → `AssignModal`; "Desasignar" (solo `mode="all"`, visible si hay asignado y `canUnassign(status)`) → `ConfirmModal tone="primary"` "Desasignar queja" / "La queja quedará sin asignar y el agente recibirá un aviso."; "Eliminar" (solo ADMIN, `tone: 'danger'`) → `ConfirmModal` "Eliminar queja" / "La queja dejará de aparecer en la bandeja. Esta acción no se puede deshacer desde el panel.".
- `AssignModal`: lista de `getSeWorkload()` seleccionable (nombre + "Pendientes: N · En proceso: M · Abiertas: X"); botón "Asignar" `isLoading`; `assignComplaint(id, assignedToId)`; éxito → toast "Queja asignada", invalida `['complaints']`, cierra. Error inline con `getErrorMessage` (`silentError: true`). Vacío: "No hay agentes SE activos.".
- Query keys `['complaints','list',mode,filters]`; `refetchInterval: 30_000`; `placeholderData: keepPreviousData`. Toasts: "Queja desasignada", "Queja eliminada"; errores por el interceptor global (sin toast manual extra).
- `Pagination` con `summary` "Mostrando X–Y de Z quejas", límite 20. `/my-complaints` en `App.tsx` monta `<ComplaintsPage mode="assigned" />` y `/complaints` `<ComplaintsPage mode="all" />`.

- [ ] **Step 1: test (falla)** `test/complaints-page.test.mjs`: `buildComplaintsQuery({ assignedToId: 'abc' })` → `'?assignedToId=abc'`; `ComplaintsPage.tsx` contiene `listAssignedComplaints`, `AssignModal`, `deleteComplaint`, `'Sin asignar'`, `useSearchParams`; `api/users.ts` contiene `'/users/se/workload'`; `api/complaints.ts` contiene `'/complaints/assigned'` y `'/complaints/types'`. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar; reemplazar stubs de `/complaints` y `/my-complaints` en `App.tsx`.
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`.
  Playwright MCP (admin): `/complaints` lista quejas; escribir en búsqueda y comprobar un solo request tras el debounce; chip "Pendientes" filtra; asignar desde el modal → toast "Queja asignada" y columna con el nombre; desasignar → "Sin asignar"; eliminar → toast "Queja eliminada"; `browser_resize` 360×800 → sin scroll horizontal y tarjetas visibles. SE en `/my-complaints`: solo sus quejas y sin acciones de gestión.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): complaints inbox and my-complaints with filters, assign modal and row actions"`

---

### Task 12: ComplaintDetailPage

**Files:**
- Create: `admin/src/pages/complaints/ComplaintDetailPage.tsx`, `admin/test/status-flow.test.mjs`; Modify: `admin/src/App.tsx`

**Interfaces:**
- Consumes: `getComplaint`, `updateComplaintStatus`, `assignComplaint`, `unassignComplaint`, `addComplaintResponse`, `allowedStatusTransitions`, `canRespond`, `canUnassign`, `AssignModal`, `Badge`, `Card`, `PageHeader`, `FormField`, `Textarea`, `Button`, `ErrorState`, `LoadingState`, `formatDate`/`formatDateTime`, `fullName`, `getFieldErrors`.
- Produces: `ComplaintDetailPage` (export nombrado, ruta `/complaints/:id` de ADMIN, SUPPORT y SE).

Fijado:
- Query `['complaints','detail',id]`, `refetchInterval: 20_000`, `enabled: Boolean(id)`.
- Cabecera: enlace "Volver" a `/my-complaints` (SE) o `/complaints` (resto); `PageHeader title="Detalle de la queja"`; Badge de estado + Badge de tipo; "Ciudadano: {fullName(createdBy)}"; "Asignado a: {fullName(assignedTo)}" o "Sin asignar"; "Creada: {formatDateTime(createdAt)}"; "Actualizada: {formatDateTime(updatedAt)}".
- Descripción completa en `Card`. Ubicación: si `locationLat != null && locationLon != null`, fila con `${locationLat.toFixed(6)}, ${locationLon.toFixed(6)}` y enlace externo `https://www.openstreetmap.org/?mlat=<lat>&mlon=<lon>#map=17/<lat>/<lon>` con `target="_blank" rel="noopener noreferrer"` y texto "Ver en OpenStreetMap" (icono `ExternalLink`). Sin mapa embebido. Si faltan: "Sin ubicación registrada.".
- Estado: ADMIN ve `Select` "Cambiar estado a…" con las transiciones de `allowedStatusTransitions(status, 'ADMIN', false)`; SE asignado ve botones por transición: "Iniciar atención" (PENDIENTE→EN_PROCESO) y "Marcar como realizado" (EN_PROCESO→REALIZADO); si no hay transiciones la sección no se muestra. `updateComplaintStatus(id, next)` → `toast.success('Estado actualizado')` e invalidar `['complaints']`. Error inline con `getErrorMessage` (`silentError: true`).
- Asignación (ADMIN/SUPPORT): "Asignar"/"Reasignar" abre `AssignModal`; "Desasignar" visible si hay asignado y `canUnassign(status)` → `ConfirmModal` (mismo copy que Task 11).
- Respuestas: lista en el orden recibido (cronológico ascendente) con `fullName(createdBy)`, `formatDateTime(createdAt)` y texto; vacía: "Aún no hay respuestas para esta queja.".
- Formulario de respuesta si `canRespond(status, role, isAssignedSe)`: `Textarea` label "Respuesta" `maxLength={2000}` con contador "N/2000" y ayuda "Al responder, la queja pasa a En proceso."; zod 1..2000; botón "Enviar respuesta" `isLoading`; `addComplaintResponse(id, response)` → `toast.success('Respuesta enviada')`, limpiar campo, invalidar detalle. Errores inline con `getFieldErrors`/`getErrorMessage` (`silentError: true`).
- 403/404: `ErrorState title="No encontramos esa queja"` `message="Puede que ya no esté disponible o que no tengas acceso."` + botón "Volver a la bandeja". Un SE que abre una queja ajena ve este estado.

- [ ] **Step 1: test (falla)** `test/status-flow.test.mjs`: `canRespond('PENDIENTE','SE',true) === true`; `canRespond('PENDIENTE','SE',false) === false`; `canRespond('REALIZADO','ADMIN',false) === true`; lectura de fuente de `ComplaintDetailPage.tsx`: contiene `openstreetmap.org`, `rel="noopener noreferrer"`, `refetchInterval: 20_000`, `'Aún no hay respuestas para esta queja.'`, `'Enviar respuesta'`, `'Iniciar atención'`. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar; reemplazar stub de `/complaints/:id` en `App.tsx`.
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`.
  Playwright MCP: admin abre una queja PENDIENTE asignada → ve descripción, "Aún no hay respuestas para esta queja." y el formulario; envía una respuesta → aparece en la lista, el Badge pasa a "En proceso" y ve el toast "Respuesta enviada"; cambia a REALIZADO con el select → Badge actualizado; el enlace "Ver en OpenStreetMap" tiene `href` con `mlat` y `mlon`; SE sobre su queja ve el botón de transición válida; SE sobre una ajena ve "No encontramos esa queja"; 360×800 sin desbordes.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): complaint detail with status flow, assignment, responses and OSM link"`

---

### Task 13: UsersPage (empleados)

**Files:**
- Create: `admin/src/pages/users/UsersPage.tsx`, `admin/src/components/users/UserFormModal.tsx`, `admin/src/components/users/UserEditModal.tsx`, `admin/src/lib/users.ts`, `admin/test/users-params.test.mjs`; Modify: `admin/src/api/users.ts`, `admin/src/App.tsx`

**Interfaces:**
- Consumes: `apiClient`, `AdminUser`, `EmployeeRole`, `getSeWorkload`, `generateInitialPassword`, `getPasswordChecks`, `PASSWORD_POLICY_MESSAGE`, `isValidCi`, `getFieldErrors`, `getErrorCode`, `getErrorDetails`, `OPEN_COMPLAINTS_CODE`, `RowActionsMenu`, `ConfirmModal`, `FilterBar`, `Pagination`, `Table*`, `Modal`, `Badge`.
- Produces: `lib/users.ts` (puro): `userListParams(params: UserListParams): Record<string, string | number | boolean>` (omite vacíos, `q` trim; `deleted: true` se envía como `deleted: true`). `api/users.ts` (ampliado): `listUsers(params: UserListParams): Promise<{ data: AdminUser[]; meta: PaginatedMeta }>` (`GET /users` con `userListParams`), `getUser(id)` (`GET /users/:id`), `createUser(input: { name; lastname; ci; email; role: EmployeeRole; password }): Promise<AdminUser>` (`POST /users`), `updateUser(id, input: Partial<{ name; lastname; email; role: EmployeeRole; isActive: boolean }>)` (`PATCH /users/:id`), `deleteUser(id)` (`DELETE /users/:id`), `restoreUser(id)` (`POST /users/:id/restore`), `getSeWorkload` (ya existente). `UsersPage`.

Fijado:
- Filtros: `q` (debounce 250, placeholder "Nombre, CI o correo", label "Buscar usuarios"), rol ("Todos", Administrador, Soporte, Agente SE, Ciudadano), estado ("Todos", "Activos", "Inactivos", "Eliminados"). Mapeo: `''` → sin filtro (el backend excluye soft-deleted por defecto); `'active'` → `isActive: true`; `'inactive'` → `isActive: false`; `'deleted'` → `deleted: true` (solo eliminados, para pintar Badge "Eliminado" y la acción Restaurar). **El mapeo vive solo en `userListParams`**. `page` vuelve a 1 al filtrar.
- Desktop: `Table` con Nombre (`fullName`), CI, Correo, Rol (Badge), Estado (Badge: Activo `success`, Inactivo `neutral`, Eliminado `danger`; texto además de color), Creado (`formatDate`), acciones. Móvil: tarjetas `Card` con los mismos datos y `RowActionsMenu`. `Pagination` con 20 por página y summary "Mostrando X–Y de Z usuarios".
- Acciones: "Editar" (`UserEditModal`: nombre, apellido, correo, rol → `updateUser`), "Activar"/"Desactivar", "Eliminar" (`danger`), "Restaurar" (si `deletedAt`), "Ver quejas asignadas" (si rol SE) → `/complaints?assignedToId=<id>`. Para el propio usuario (`user.id === row.id`): acciones destructivas, cambio de rol y desactivación `disabled` con hint "No puedes cambiar tu propio rol ni desactivar tu cuenta.".
- `PageHeader actions`: botón "Nuevo empleado" → `UserFormModal`: `name` ("Nombre"), `lastname` ("Apellido"), `ci` ("CI", `inputMode="numeric"`, solo dígitos 5..10; error "La CI debe tener entre 5 y 10 dígitos"), `email` ("Correo"), `role` ("Rol", opciones de `EMPLOYEE_ROLE_OPTIONS`), `password` ("Contraseña inicial", `PasswordInput`) con botón "Generar" (`generateInitialPassword()`), botón "Copiar" (`navigator.clipboard.writeText` → toast "Contraseña copiada"), checklist `getPasswordChecks` (icono + texto) y aviso "La persona deberá cambiar esta contraseña al iniciar sesión.". Valida con zod (incluye política); `createUser` con `silentError: true`; éxito → toast "Empleado creado", invalida `['users']`, cierra; errores por campo con `getFieldErrors` (email/CI duplicados) y general con `getErrorMessage`.
- **409 `USER_HAS_OPEN_COMPLAINTS`** en desactivar, cambiar rol o eliminar: `getErrorCode(err) === OPEN_COMPLAINTS_CODE` y `count = getErrorDetails<{ count: number }>(err)?.count`. Banner inline (`role="alert"`) en el modal/confirmación: `No se puede completar: este agente tiene ${count} queja(s) abierta(s). Reasígnalas antes de continuar.` + `Link to={\`/complaints?assignedToId=${id}\`} className="underline"` "Ver quejas del agente". Sin toast genérico para este caso (`silentError: true` en `updateUser`/`deleteUser`).
- Restaurar: `ConfirmModal tone="primary"` "Restaurar cuenta" / "La cuenta volverá a estar activa y podrá iniciar sesión con su contraseña actual." → `restoreUser` → toast "Cuenta restaurada".
- Eliminar: `ConfirmModal tone="danger"` "Eliminar usuario" / "La cuenta se marcará como eliminada y no podrá iniciar sesión. Podrás restaurarla después." → `deleteUser` → toast "Usuario eliminado". Desactivar: toast "Usuario desactivado"; activar: "Usuario activado". Cada mutación invalida `['users']` (y `['complaints']` si cambió rol/asignaciones).
- Query `['users','list',filters]` sin `refetchInterval`.

- [ ] **Step 1: test (falla)** `test/users-params.test.mjs`: `userListParams({ page: 1, limit: 20, q: ' ana ', role: 'SE', isActive: true })` → `{ page: 1, limit: 20, q: 'ana', role: 'SE', isActive: true }`; `userListParams({ deleted: true })` → `{ deleted: true }`; `userListParams({ q: '' })` → `{}`. Lectura de fuente: `UsersPage.tsx` contiene `OPEN_COMPLAINTS_CODE`, `'/complaints?assignedToId=`, `'Nuevo empleado'`, `generateInitialPassword`, `'Empleado creado'`; `api/users.ts` contiene `'/users'`, ```/users/${id}```, ```/users/${id}/restore```. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar; reemplazar stub de `/users`.
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`.
  Playwright MCP (admin): "Nuevo empleado" con contraseña generada → aparece en la tabla con su rol; editarlo; filtrar "Eliminados" tras eliminar → aparece con Badge "Eliminado" y "Restaurar" lo devuelve a Activo; entrar con la cuenta nueva → cae en `/profile` con el modal forzado no descartable (Escape no cierra); como admin, desactivar a un SE con quejas abiertas → banner con conteo y enlace que lleva a `/complaints?assignedToId=<id>` con el filtro precargado; acciones de la fila propia deshabilitadas; 360×800 sin desbordes.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): users management with employee creation and open-complaints guard"`

---

### Task 14: ComplaintTypesPage

**Files:**
- Create: `admin/src/pages/complaint-types/ComplaintTypesPage.tsx`, `admin/src/components/complaints/ComplaintTypeFormModal.tsx`, `admin/test/types-contract.test.mjs`; Modify: `admin/src/App.tsx`

**Interfaces:**
- Consumes: `getComplaintTypes`, `createComplaintType`, `updateComplaintType`, `deleteComplaintType`, `ComplaintType`, `ConfirmModal`, `Modal`, `FormField`, `Input`, `Badge`, `Table*`, `RowActionsMenu`, `EmptyState`, `ErrorState`, `LoadingState`, `PageHeader`, `getErrorMessage`.
- Produces: `ComplaintTypesPage`.

Fijado:
- Query `['complaint-types','all']` → `getComplaintTypes(true)` (activas e inactivas); sin `refetchInterval`; invalidar `['complaint-types']` (y `['complaints']` cuando cambia nombre o `active`) en cada mutación.
- Tabla desktop: Nombre, Estado (Badge "Activo" success / "Inactivo" neutral), acciones; en móvil filas apiladas con las mismas acciones (sin scroll horizontal de página).
- `PageHeader actions`: "Nuevo tipo" → modal con `Input` "Nombre" (reglas 2..60: "El nombre debe tener al menos 2 caracteres", "Máximo 60 caracteres"); `createComplaintType`; éxito → toast "Tipo creado".
- Acciones: "Renombrar" (mismo modal precargado → `updateComplaintType(id, { name })`; toast "Tipo actualizado"), "Desactivar"/"Activar" (`updateComplaintType(id, { active })`; toast "Tipo desactivado"/"Tipo activado"), "Eliminar" (`danger`; `ConfirmModal` "Eliminar tipo de queja" / "El tipo dejará de estar disponible para nuevas quejas.").
- **409 al borrar** (tipo con quejas asociadas): `deleteComplaintType` con `silentError: true`; el `ConfirmModal` no se cierra y muestra banner `role="alert"` con el mensaje del API si viene, o `'Este tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.'`. Toast adicional con el mismo mensaje legible.
- Errores de validación por campo con `getFieldErrors`.

- [ ] **Step 1: test (falla)** `test/types-contract.test.mjs`: `api/complaints.ts` contiene `'/complaints/types'` y ```/complaints/types/${id}``` (PATCH y DELETE) e `includeInactive=true`; `ComplaintTypesPage.tsx` contiene `'Nuevo tipo'`, `'Renombrar'`, `'Desactivar'`, `'Este tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.'`, `deleteComplaintType`. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar; reemplazar stub de `/complaint-types`.
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`.
  Playwright MCP (admin): crear "Pruebas E2E" → aparece; renombrar → cambio visible; desactivar → Badge "Inactivo" y desaparece del select de tipos en `/complaints` (que usa `includeInactive=false`); intentar eliminar un tipo con quejas ("Alumbrado") → modal muestra el 409 y sugiere desactivar sin cerrarse; eliminar "Pruebas E2E" → desaparece y toast.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): complaint types management with 409 handling"`

---

### Task 15: ProfilePage, cambio de contraseña y logout

**Files:**
- Create: `admin/src/pages/profile/ProfilePage.tsx`, `admin/test/profile-contract.test.mjs`; Modify: `admin/src/components/layout/Header.tsx`, `admin/src/components/layout/Sidebar.tsx`, `admin/src/App.tsx`

**Interfaces:**
- Consumes: `authApi.getMe/updateMe`, `ChangePasswordModal` (Task 9), `useAuthStore.user/setUser`, `homePathForRole`, `PageHeader`, `Card`, `FormField`, `Input`, `PasswordInput`.
- Produces: `ProfilePage`; en `Header`, el item "Cambiar contraseña" abre `ChangePasswordModal` con `forced={false}`.

Fijado:
- Dos `Card` bajo `PageHeader title="Mi perfil"`: "Datos personales" y "Cambiar contraseña".
- Datos: form con `name` ("Nombre"), `lastname` ("Apellido"), `email` ("Correo"); valores iniciales del `user` del store y refresco con query `['auth','me']` → `getMe()` → `setUser`; `updateMe({ name, lastname, email })`; éxito → `setUser(res)`, toast "Datos actualizados"; errores por campo (`getFieldErrors`) y general inline (`silentError: true`).
- Contraseña: la tarjeta muestra el botón "Cambiar contraseña" que abre `<ChangePasswordModal open forced={false} onClose={...} />` (Task 9), que ya trae los campos actual/nueva/confirmar, la checklist de `getPasswordChecks` y la validación de coincidencia. Tras éxito: toast "Contraseña actualizada correctamente" y cierre del modal. La contraseña nunca se autocompleta ni se registra en consola.
- **Modo forzado** (`user.mustChangePassword`): `ProfilePage` muestra solo la tarjeta de contraseña y monta `<ChangePasswordModal open forced onClose={() => {}} />`; al completar (lógica de Task 9) refresca token, limpia el flag y navega a `homePathForRole(user.role)`. El `Sidebar` ya muestra solo "Mi perfil" en ese estado (Task 8). El backend responde 403 `PASSWORD_CHANGE_REQUIRED` en cualquier otro endpoint.
- Cerrar sesión: en el menú de cuenta del `Header`, "Cerrar sesión" → `try { await authApi.logout() } catch {} finally { logout() }` (el store limpia y redirige a `/login`). Nunca se imprime token ni cookie.

- [ ] **Step 1: test (falla)** `test/profile-contract.test.mjs`: `ProfilePage.tsx` contiene `authApi.getMe` (o `getMe`), `updateMe`, `ChangePasswordModal`, `forced`, `'Mi perfil'`, `'Datos actualizados'`; `Header.tsx` contiene `authApi.logout`, `'Cerrar sesión'`; en todos los archivos de `src/` no hay `console.log` con `token` ni `console.log` de request/headers. Run `npm test` → FAIL.
- [ ] **Step 2:** implementar; reemplazar stub de `/profile`; conectar el item del Header.
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`.
  Playwright MCP: con `soporte@quejas.local` abrir `/profile`, cambiar nombre → toast y el Header refleja el nombre nuevo; cambio de contraseña con actual incorrecta → inline "La contraseña actual no es correcta."; con la correcta (cuenta desechable) → toast y luego logout; "Cerrar sesión" → `/login`; recargar → sigue sin sesión.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): profile page, password change and logout"`

---

### Task 16: NotFound y decisión PWA

**Files:**
- Create/Modify: `admin/src/pages/NotFoundPage.tsx`, `admin/test/ui-exports.test.mjs`

**Interfaces:**
- Consumes: `PageHeader`, `Button`, `useAuthStore`, `homePathForRole`.
- Produces: `NotFoundPage`.

Fijado:
- **PWA: no requerida por el spec** (§8 no pide instalación ni offline). No se crean `public/manifest.json`, `public/sw.js` ni `src/lib/pwa.ts`. Documentar "Sin PWA en v1" en `admin/DESIGN.md` y `admin/README.md`.
- `NotFoundPage`: `h1` "Página no encontrada", texto "La dirección que buscas no existe o cambió de lugar.", botón "Volver al inicio" que navega a `homePathForRole(user?.role)` (o `/login` si no hay sesión). Centrado en el alto disponible del `<main>`, sin desbordes a 360. Funciona dentro del shell y fuera del shell (`*` en `App.tsx`).

- [ ] **Step 1: test (falla)** `ui-exports.test.mjs`: agrega `pages/NotFoundPage.tsx` exportando `NotFoundPage` y afirma que no existen `admin/public/manifest.json` ni `admin/public/sw.js`. Run `npm test` → FAIL si falta el export/archivo.
- [ ] **Step 2:** implementar.
- [ ] **Step 3:** `npm test`, `npx tsc -b --noEmit`, `npm run lint`, `npm run build`.
  Playwright MCP: `http://localhost:5173/ruta-inexistente` → "Página no encontrada" y el botón navega; 360×800 sin scroll horizontal.
- [ ] **Step 4:** `git add admin && git commit -m "feat(admin): not-found page and explicit no-PWA decision"`

---

### Task 17: Verificación final y recorrido en navegador

**Files:**
- Create: `admin/README.md` (arranque local, `VITE_API_URL`, cuentas semilla, comandos de verificación, "Sin PWA en v1")
- Modify: solo correcciones que salgan de la verificación

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: evidencia de los criterios de aceptación del spec §13 para el admin.

- [ ] **Step 1: estáticos**

```bash
cd admin
npx tsc -b --noEmit
npm run lint
npm test
npm run build
```
Esperado: los cuatro comandos en verde, sin warnings (`oxlint --deny-warnings`). Si algo falla, corregir y repetir; no se avanza con salida roja.

- [ ] **Step 2: arranque local contra el backend**

Backend NestJS (plan `2026-12-30-api-nestjs.md`) en `http://localhost:4000` con la semilla del §7.1 y MySQL en `13308`; `cd admin && npm run dev` en `http://localhost:5173`. Verificar `curl -s http://localhost:5173/api/v1/health` → envelope con `success: true`.

- [ ] **Step 3: recorrido funcional completo (Playwright MCP)**

Cuentas semilla: `admin@quejas.local / Admin12345!`, `soporte@quejas.local / Soporte12345!`, `se@quejas.local / Agente12345!`. Para cada paso, aserciones con `browser_snapshot`, `browser_network_request` y `browser_console_messages`:
1. Login de las 3 cuentas: ADMIN y SUPPORT aterrizan en `/dashboard`, SE en `/my-complaints`; el sidebar muestra solo sus entradas. `ciudadano@quejas.local` no entra ("Solo personal autorizado").
2. Dashboard admin: 5 tarjetas con números y "Últimas quejas"; se emite una nueva petición a `/complaints/stats` al pasar el intervalo de 30 s.
3. Bandeja admin/soporte: búsqueda con debounce, filtros de estado/tipo/asignado, chips con conteo, paginación, asignar, desasignar, eliminar (solo ADMIN), ver detalle.
4. Detalle: transición de estado por ADMIN, respuesta, enlace a OpenStreetMap; SE sobre queja propia: "Iniciar atención" y "Marcar como realizado"; SE sobre queja ajena: "No encontramos esa queja".
5. Usuarios (ADMIN): crear empleado con contraseña generada, editar, cambiar rol, desactivar, eliminar, filtrar Eliminados, restaurar; 409 de SE con quejas abiertas con conteo y enlace a la bandeja filtrada.
6. Tipos (ADMIN): crear, renombrar, desactivar, reactivar, eliminar; 409 al borrar un tipo con quejas.
7. Perfil: cambiar nombre, cambiar contraseña (cuenta desechable), logout y re-login con la nueva contraseña.
8. Sesión: recargar en una ruta protegida restaura la sesión vía `POST /auth/refresh`; borrar la cookie `ql_rt` del contexto del navegador (`browser_run_code_unsafe` con `context.clearCookies()` si está disponible; si no, abrir contexto limpio) y navegar a `/dashboard` → termina en `/login` sin bucle de refresh; `localStorage.getItem('ql-auth')` no contiene `accessToken` ni `refreshToken`.
9. `browser_console_messages`: sin errores no esperados; ningún mensaje con `Bearer` ni tokens.

- [ ] **Step 4: matriz responsive, temas, movimiento y teclado**

- `browser_resize` 360×800, 768×1024 y 1280×800 en `/login`, `/dashboard`, `/complaints`, `/complaints/:id`, `/users`, `/complaint-types`, `/profile`: en cada uno `document.documentElement.scrollWidth <= window.innerWidth`; capturas (`browser_take_screenshot`) en claro y oscuro.
- Tema oscuro: cambiar con `ThemeToggle` a oscuro y recargar → persiste sin destello claro; con `browser_emulate_media({ colorScheme: 'dark' })` y modo `system` → fondo `rgb(11, 13, 22)`.
- `browser_emulate_media({ reducedMotion: 'reduce' })`: abrir un modal y verificar `getComputedStyle(document.querySelector('.modal-panel')).animationName === 'none'`; el skeleton no pulsa.
- Teclado: recorrer con Tab `/complaints` y confirmar `document.activeElement.matches(':focus-visible')` con outline visible en cada parada; abrir `AssignModal` con Enter, Tab atrapado dentro, Escape lo cierra y el foco vuelve al disparador; con un botón `aria-busy="true"`, Cmd/Ctrl+Enter no re-dispara el submit.

- [ ] **Step 5: detector de diseño**

```bash
~/.config/opencode/skills/impeccable/scripts/impeccable detect admin/dist
```
(con `npm run build` recién hecho; si el CLI pide URL, usar `npm run preview` y `http://localhost:4173`). Esperado: sin hallazgos no justificados. Cada hallazgo se corrige o se justifica por escrito; exit 1 significa que no se pudo escanear el objetivo y hay que arreglar el objetivo, no ignorarlo.

- [ ] **Step 6: commit final** `git add admin && git commit -m "docs(admin): README with local setup and verification commands"`

---

## Riesgos y suposiciones de contrato

- **Listado de usuarios con soft-deleted**: resuelto en el spec §6.3 y en el plan del backend: `GET /users` acepta `deleted=true` (solo soft-deleted) y excluye soft-deleted cuando falta; el mapeo vive en `userListParams` (`src/lib/users.ts`).
- **Shape de `GET /users/se/workload`**: fijado en el spec §6.3 y en el plan del backend: `SeWorkloadAgent { id, name, lastname, email, counts: Record<ComplaintStatus, number>, total }` en `src/types/index.ts` + `api/users.ts`.
- **Respuesta de `PATCH /auth/change-password`**: resuelto en spec §6.2 y plan backend: devuelve sesión nueva `{ accessToken, refreshToken, user }` y setea cookie `ql_rt`; el admin la aplica con `setAuth(session.user, session.accessToken)` y olvida `mustChangePassword`.
- **Cookie `ql_rt`**: path `/api/v1/auth`, `sameSite lax`, `secure` en producción. En dev el proxy de Vite conserva el origen `localhost:5173`; en producción el admin lo sirve la misma API (mismo origen). Otro origen exige CORS con `credentials: true` (ya en §6.1).
- **Race de bootstrap**: `ProtectedRoute` espera a `isBootstrapping` antes de redirigir; sin cookie se ve `LoadingState` y luego `/login`, sin bucles (single-flight + `clearSession`).
- **`node --test` importa `.ts`**: requiere Node con type stripping (22+ por defecto; 20.6+ con flag). Si el entorno es anterior, actualizar Node; no convertir los tests a `ts-node`.
- **`@fontsource/plus-jakarta-sans`**: fijar la versión que resuelva `npm view @fontsource/plus-jakarta-sans version` al instalar (Task 1).

## Criterios de éxito

- [ ] `cd admin && npx tsc -b --noEmit`, `npm run lint`, `npm test` y `npm run build` en verde.
- [ ] `test/no-hex.test.mjs` y `test/tokens.test.mjs` verdes: ningún hex/rgb crudo en `src/**/*.tsx`/`*.ts` y paleta fijada presente.
- [ ] Las 3 cuentas semilla entran y aterrizan en su home; `ciudadano@quejas.local` recibe "Solo personal autorizado".
- [ ] Bandeja: filtros, chips, paginación, asignar, desasignar, eliminar (solo ADMIN); `/my-complaints` para SE; detalle con transiciones válidas por rol, respuestas y enlace OpenStreetMap.
- [ ] Usuarios: crear/editar/cambiar rol/desactivar/eliminar/restaurar; 409 de SE con quejas abiertas con conteo y enlace; acciones propias deshabilitadas.
- [ ] Tipos: crear/renombrar/activar-desactivar/eliminar; 409 sugiere desactivar.
- [ ] Perfil: editar datos, cambiar contraseña, logout; `mustChangePassword` fuerza `/profile` con modal no descartable.
- [ ] Access token nunca en storage; `refreshToken` nunca en JS; sin logs de tokens.
- [ ] Recorrido Playwright a 360/768/1280, claro/oscuro, reduced-motion y teclado con foco visible, sin desbordes horizontales.
- [ ] `impeccable detect` sin hallazgos no justificados.
