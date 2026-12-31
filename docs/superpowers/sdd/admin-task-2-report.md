# Task 2 report — Identidad visual: tokens, tipografía y base

**Status:** COMPLETE
**Commit:** `51b2f16` — `feat(admin): indigo/amber design tokens, Plus Jakarta Sans and base layer`
**Branch:** `main`

## Files

- Modified: `admin/src/index.css`
- Created: `admin/test/tokens.test.mjs`, `admin/src/lib/zod.ts`, `admin/src/lib/cn.ts`, `admin/DESIGN.md`

## Implementación

- `@theme inline` con los 42 tokens de color mapeados a variables CSS, `--font-sans` / `--font-display`, escala fluida `--text-fluid-*`, escala tipográfica completa (`display`, `headline-*`, `body-md`, `label-md`, `label-caps`), radios 4/10/16/16/20 px y alias de sombras (`shadow-card`, `shadow-overlay`, `shadow-modal`, `shadow-xs|sm|soft|chip|segment|halo`).
- Paletas claras (`:root`) y oscuras (`.dark`) fijadas exactamente según la tabla del plan (índigo primario, ámbar acento, semánticos de estado). `.dark` se coloca antes de `@custom-variant dark` para cumplir el split claro/oscuro del test de tokens.
- Fuente Plus Jakarta Sans empaquetada vía `@fontsource` (imports existentes en `main.tsx`); sin referencias a `fonts.googleapis.com` ni `fonts.gstatic.com`.
- `@layer base`: `color-scheme`, `border-color` global, `body` con fondo, halo radial `color-mix(... 5% ...)`, `min-height: 100dvh`, antialiasing; inputs a 16 px en `pointer: coarse`; `cursor: pointer` en botones habilitados; `:focus-visible` con `outline: 2px solid var(--ring)` y offset 2; `::selection` con primario.
- `@layer utilities`: `.fluid-container`, `.grid-fluid`, `.grid-fluid-sm`, `.modal-overlay(-out)`, `.modal-panel(-out)` (hoja móvil bajo 640 px), `.skeleton`, `.page-enter`, `.card-enter`, `.tabs-indicator`, `.surface-glow`, `.focus-halo`.
- Keyframes: `modal-overlay-*`, `modal-panel-*`, `modal-sheet-*`, `page-enter`, `skeleton-pulse`, `card-enter-in`.
- `@media (prefers-reduced-motion: reduce)` anula animaciones y transiciones (incluido `.tabs-indicator`) y fija `opacity: 1; transform: none`.
- Override de toasts sonner tipo `info` con `--info-soft`, `--info-foreground` y `color-mix`.
- `src/lib/zod.ts` con `z.config({ jitless: true })`; `src/lib/cn.ts` con `clsx` + `twMerge`.
- `DESIGN.md` con ambas tablas de paleta, escala tipográfica, radios, sombras, reglas de estado, foco/AA y la línea "Sin PWA en v1".

## Verificación ejecutada

### Tests (rojo → verde)

Antes de implementar: `cd admin && npm test` → 5 pass / 4 fail (`tokens.test.mjs` falló por tokens ausentes y `src/lib/zod.ts` inexistente).

Después de implementar:

```text
cd admin && npm test
✔ package.json fija scripts, deps del stack y nada de Next.js
✔ vite: alias @ y proxy /api a :4000
✔ tsconfig: strict y paths @/*
✔ index.html: es, root, título de marca y script de tema pre-React
✔ .env.example documenta la base del API
✔ theme inline mapea todos los tokens
✔ paleta clara y oscura fijadas
✔ escala, sombras, foco y movimiento reducido
✔ fuente empaquetada y zod jitless
ℹ tests 9
ℹ pass 9
ℹ fail 0
```

### Build, tipos y lint

```text
cd admin && npm run build
> tsc -b && vite build
✓ 21 modules transformed.
✓ built in 98ms
dist/index.html + assets CSS/JS + woff/woff2 de Plus Jakarta Sans
```

```text
cd admin && npx tsc -b --noEmit && npm run lint
> oxlint --deny-warnings
(sin errores)
```

Nota: `vite build` emite un warning no bloqueante de Task 1 sobre `__dirname` en `vite.config.ts` (no se tocó en esta tarea).

### Navegador real (Playwright MCP + `npm run dev`)

El puerto 5173 en IPv6 (`localhost`) estaba ocupado por otra app; se validó `http://127.0.0.1:5173` con el dev server de `admin/`.

- `getComputedStyle(document.body).backgroundColor` en claro → `rgb(247, 247, 251)` (esperado).
- Tras `document.documentElement.classList.add('dark')` → `rgb(11, 13, 22)` (esperado); `color` claro `rgb(19, 26, 42)`, oscuro `rgb(232, 234, 246)`.
- `--radius-md` computado → `10px`.
- Fuente computada en `body` → `"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`.
- `document.fonts.check('600 16px "Plus Jakarta Sans"')`: en una página nueva devuelve `false` porque la cara de peso 600 es lazy y el `App.tsx` provisional solo usa 400/700; tras `await document.fonts.load('600 16px "Plus Jakarta Sans"')` devuelve `true` (cara cargada desde los assets empaquetados, sin red externa).
- `prefers-reduced-motion: reduce` con `.skeleton.page-enter.card-enter` → `animationName: none`, `opacity: 1`, `transform: none`.
- Foco de botón → `outline: solid 2px rgb(55, 48, 163)`, `outline-offset: 2px`.

### Contraste AA (pares reales usados)

Calculado con luminancia relativa WCAG; todos los pares ≥ 4.5:1:

- Claro: foreground/background 16.26, foreground/card 17.37, primary-foreground/primary 9.93, primary/background 9.30, primary-soft-fg/primary-soft 9.72, secondary-fg/secondary 6.29, accent-fg/accent 6.74, accent-soft-fg/accent-soft 6.37, destructive-fg/destructive 6.47, destructive-strong/destructive-soft 8.20, success-fg/success-soft 6.78, warning-fg/warning-soft 6.37, info-fg/info-soft 8.49, muted-fg/muted 6.65.
- Oscuro: foreground/background 16.18, foreground/card 14.72, primary-fg/primary 8.14, primary/background 9.72, primary-soft-fg/primary-soft 9.80, secondary-fg/secondary 6.35, accent-fg/accent 10.09, accent-soft-fg/accent-soft 9.62, destructive-fg/destructive 7.72, destructive-strong/destructive-soft 11.84, success-fg/success-soft 9.59, warning-fg/warning-soft 9.62, info-fg/info-soft 9.38, muted-fg/muted 7.37.

## Concern

- `document.fonts.check('600 16px "Plus Jakarta Sans"')` no devuelve `true` en frío hasta que el peso 600 se usa o se llama `document.fonts.load`; es comportamiento normal de fuentes lazy, no un fallo de empaquetado. No se añadió hack en CSS/App para forzarlo.
