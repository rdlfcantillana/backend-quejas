# DESIGN.md — Línea de Quejas (admin)

Sistema visual del panel administrativo. Todo componente usa los tokens de `src/index.css`; no se escriben hex, rgb ni hsl crudos en `.tsx` ni en `.ts` de UI.

## Color — claro (`:root`)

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

## Color — oscuro (`.dark`)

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

El tema se elige con `mode: 'light' | 'dark' | 'system'` en la clave localStorage `ql-theme`; un script inline pre-React en `index.html` agrega la clase `dark` al elemento raíz antes de montar React.

## Tipografía

**Plus Jakarta Sans** (400/500/600/700/800) empaquetada con `@fontsource/plus-jakarta-sans`; sin `fonts.googleapis.com` ni `fonts.gstatic.com`. `--font-sans` y `--font-display` apuntan a la misma familia; los `h1`–`h6` usan `font-display`.

| Token | Tamaño / línea | Peso | Tracking | Uso |
|---|---|---|---|---|
| `text-display` | 56 / 64 | 800 | -0.03em | Título de marca |
| `text-headline-xl` | 36 / 44 | 700 | -0.025em | Titular de sección |
| `text-headline-lg` | 28 / 36 | 700 | -0.02em | `PageHeader` |
| `text-headline-md` | 22 / 30 | 600 | -0.015em | Título de modal, KPI |
| `text-headline-sm` | 18 / 26 | 600 | -0.01em | Título de tarjeta |
| `text-body-md` | 15 / 22 | 400 | -0.005em | Cuerpo y descripciones |
| `text-label-md` | 12 / 16 | 600 | 0.02em | Badges y pills |
| `text-label-caps` | 11 / 16 | 700 | 0.08em | Cabecera de tabla, eyebrows |

Escala fluida: `--text-fluid-xs` a `--text-fluid-2xl` con `clamp()` en rem. Números comparables en `tabular-nums`.

## Radios

`rounded-sm` 4 px (avisos), `rounded-md` 10 px (botones/inputs), `rounded-lg` y `rounded-xl` 16 px (tarjetas/tablas), `rounded-2xl` 20 px (hojas móviles), pill con `rounded-full`.

## Sombras y elevación

| Token | Valor |
|---|---|
| `--elevation-1` / `--shadow-card` (y `shadow-xs|sm|soft`) | `0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px -1px rgba(15, 23, 42, 0.02)` |
| `--elevation-2` / `--shadow-overlay` | `0 10px 25px -5px rgba(55, 48, 163, 0.10), 0 8px 10px -6px rgba(15, 23, 42, 0.04)` |
| `--elevation-3` / `--shadow-modal` | `0 25px 50px -12px rgba(15, 23, 42, 0.15)` |
| `--elevation-chip` / `--shadow-chip` | `0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 1px -1px rgba(15, 23, 42, 0.04)` |
| `--elevation-segment` / `--shadow-segment` | `0 2px 6px -2px rgba(55, 48, 163, 0.18), 0 1px 2px rgba(15, 23, 42, 0.06)` |
| `--elevation-halo` / `--shadow-halo` | `0 0 0 3px var(--ring-halo)` |

En tema oscuro se redefinen con negros (`rgba(0, 0, 0, 0.4 / 0.45 / 0.6)`).

## Reglas de estado

- PENDIENTE: `bg-warning-soft` + `text-warning-foreground`.
- EN_PROCESO: `bg-info-soft` + `text-info-foreground`.
- REALIZADO: `bg-success-soft` + `text-success-foreground`.
- Destructivo: `bg-destructive-soft` + `text-destructive-strong`.
- Ámbar (`--accent`) solo para atención puntual; un solo acento de marca por pantalla.
- Los estados nunca se comunican solo por color: siempre color + texto o icono.

## Foco y accesibilidad

- WCAG 2.2 AA en claro y oscuro: 4.5:1 texto normal, 3:1 texto grande y elementos no textuales significativos.
- Foco visible: `outline: 2px solid var(--ring)` con `outline-offset: 2px`; `:focus-visible` global.
- Navegación por teclado completa, modal con foco atrapado, Escape y retorno de foco.
- Targets ≥24×24 CSS px (44 px en acciones táctiles).
- `prefers-reduced-motion: reduce` anula animaciones y transiciones y fija `opacity: 1; transform: none`.
- Responsive mobile first en 360 / 768 / 1280 sin desbordes horizontales.

Sin PWA en v1: no se crean `manifest.json` ni service worker.
