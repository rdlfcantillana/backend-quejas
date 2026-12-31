# DESIGN.md — Línea de Quejas (admin)

Sistema visual del panel administrativo. Todo componente usa los tokens de `src/index.css`; no se escriben hex, rgb ni hsl crudos en `.tsx` ni en `.ts` de UI.

Dirección: **civic record-keeper**. Panel de triage municipal, modo Operate, densidad 7. El petróleo profundo es la voz de marca; la caléndula es el único acento de atención; el resto son neutros de papel institucional. Sin mallas radiales, sin vidrio, sin degradados decorativos.

## Color — claro (`:root`)

| Token | Valor | Token | Valor |
|---|---|---|---|
| `--background` | `#eef0ea` | `--foreground` | `#16232b` |
| `--card` | `#fcfdf9` | `--card-foreground` | `#16232b` |
| `--surface` | `#fcfdf9` | `--surface-container-low` | `#e7eae2` |
| `--surface-container` | `#dee2d8` | `--surface-container-high` | `#d3d8cc` |
| `--primary` | `#0e4f55` | `--primary-foreground` | `#ffffff` |
| `--primary-hover` | `#0a3d42` | `--primary-soft` | `#dcebe9` |
| `--primary-soft-foreground` | `#0b3d42` | `--secondary` | `#1f6b70` |
| `--secondary-foreground` | `#ffffff` | `--secondary-soft` | `#d7e8e6` |
| `--accent` | `#c07a00` | `--accent-foreground` | `#2a1a00` |
| `--accent-soft` | `#fbecc6` | `--accent-soft-foreground` | `#6b4700` |
| `--destructive` | `#a1231b` | `--destructive-foreground` | `#ffffff` |
| `--destructive-soft` | `#fbe4df` | `--destructive-strong` | `#7a1710` |
| `--success` | `#146c4f` | `--success-foreground` | `#0b4f39` |
| `--success-soft` | `#d9efe5` | `--warning` | `#a35f00` |
| `--warning-foreground` | `#6b4200` | `--warning-soft` | `#fbecc6` |
| `--info` | `#1a5f8a` | `--info-foreground` | `#124a6d` |
| `--info-soft` | `#dcebf4` | `--muted` | `#e5e8e0` |
| `--muted-foreground` | `#4a5a56` | `--border` | `#d5dacd` |
| `--outline` | `#687770` | `--outline-variant` | `#bfc5b6` |
| `--input` | `#879186` | `--ring` | `#0e4f55` |
| `--ring-halo` | `rgb(14 79 85 / 0.16)` | `--overlay` | `rgb(20 34 39 / 0.48)` |
| `--scrollbar-thumb` | `#b9c0b2` | | |

## Color — oscuro (`.dark`)

Tema pizarra-petróleo diseñado para uso nocturno: superficies con escalón real, bordes que cargan la elevación y primario menta-petróleo.

| Token | Valor | Token | Valor |
|---|---|---|---|
| `--background` | `#0c1417` | `--foreground` | `#e7ece9` |
| `--card` | `#121d21` | `--card-foreground` | `#e7ece9` |
| `--surface` | `#121d21` | `--surface-container-low` | `#16242a` |
| `--surface-container` | `#1b2c33` | `--surface-container-high` | `#22363e` |
| `--primary` | `#6cc5bf` | `--primary-foreground` | `#082e31` |
| `--primary-hover` | `#8bd6d0` | `--primary-soft` | `#123c40` |
| `--primary-soft-foreground` | `#a8e2dd` | `--secondary` | `#7cc1ba` |
| `--secondary-foreground` | `#062a2c` | `--secondary-soft` | `#143a3d` |
| `--accent` | `#e9b44c` | `--accent-foreground` | `#2a1c00` |
| `--accent-soft` | `#3d2f0d` | `--accent-soft-foreground` | `#f5cf7c` |
| `--destructive` | `#f29287` | `--destructive-foreground` | `#3d0703` |
| `--destructive-soft` | `#3c1714` | `--destructive-strong` | `#ffc4bc` |
| `--success` | `#4fc796` | `--success-foreground` | `#86e3bd` |
| `--success-soft` | `#0e3327` | `--warning` | `#e6b055` |
| `--warning-foreground` | `#f2cb82` | `--warning-soft` | `#3a2c0d` |
| `--info` | `#86bfe6` | `--info-foreground` | `#a9d3f0` |
| `--info-soft` | `#122e42` | `--muted` | `#17252b` |
| `--muted-foreground` | `#a6b6b9` | `--border` | `#22343a` |
| `--outline` | `#8ea1a5` | `--outline-variant` | `#2e444c` |
| `--input` | `#56747c` | `--ring` | `#7fd2cc` |
| `--ring-halo` | `rgb(127 210 204 / 0.22)` | `--overlay` | `rgb(3 8 10 / 0.72)` |
| `--scrollbar-thumb` | `#2e444c` | | |

El tema se elige con `mode: 'light' | 'dark' | 'system'` en la clave localStorage `ql-theme`; un script inline pre-React en `index.html` agrega la clase `dark` al elemento raíz antes de montar React.

## Tipografía

**Public Sans** (400/500/600/700/800) para interfaz y marca; **IBM Plex Mono** (400/500/600) para folios, fechas y series numéricas. Ambas empaquetadas con `@fontsource`; sin `fonts.googleapis.com` ni `fonts.gstatic.com`. `--font-sans` y `--font-display` apuntan a Public Sans; `font-mono` apunta a IBM Plex Mono (`--font-code`).

| Token | Tamaño / línea | Peso | Tracking | Uso |
|---|---|---|---|---|
| `text-display` | 52 / 56 | 800 | -0.03em | Titular de marca |
| `text-headline-xl` | 30 / 36 | 700 | -0.022em | Titular de sección |
| `text-headline-lg` | 24 / 31 | 700 | -0.02em | `PageHeader` |
| `text-headline-md` | 19 / 26 | 600 | -0.012em | Título de modal, KPI |
| `text-headline-sm` | 16 / 24 | 600 | -0.008em | Título de tarjeta |
| `text-body-md` | 15 / 23 | 400 | -0.003em | Cuerpo y descripciones |
| `text-label-md` | 12 / 16 | 600 | 0.01em | Badges y pills |
| `text-label-caps` | 11 / 16 | 700 | 0.06em | Reservado; el panel ya no usa versalitas decorativas |

Escala fluida: `--text-fluid-xs` a `--text-fluid-2xl` con `clamp()` en rem. Números comparables en `tabular-nums`; fechas, CI y folios en `font-mono` (utilidad `.folio`). Duración de motion: `--duration-fast: 150ms`, `--duration-base: 200ms`.

## Radios

`rounded-sm` 4 px (badges, chips), `rounded-md` 6 px (botones, inputs, items de navegación), `rounded-lg` 10 px (tarjetas, tablas, menús), `rounded-xl` 12 px (paneles), `rounded-2xl` 16 px (hojas móviles), pill con `rounded-full` solo en contadores y avatares circulares.

## Sombras y elevación

| Token | Claro | Oscuro |
|---|---|---|
| `--elevation-1` / `--shadow-card` (y `shadow-xs\|sm\|soft`) | `0 1px 2px rgba(22,35,43,.06), 0 1px 1px -1px rgba(22,35,43,.05)` | `0 1px 2px rgba(0,0,0,.45), 0 1px 0 rgba(255,255,255,.02) inset` |
| `--elevation-2` / `--shadow-overlay` | `0 12px 28px -8px rgba(14,79,85,.16), 0 2px 4px rgba(22,35,43,.06)` | `0 12px 28px -8px rgba(0,0,0,.55), 0 2px 6px rgba(0,0,0,.35)` |
| `--elevation-3` / `--shadow-modal` | `0 28px 56px -16px rgba(12,35,40,.28)` | `0 28px 60px -16px rgba(0,0,0,.7)` |
| `--elevation-chip` / `--shadow-chip` | `0 1px 2px rgba(22,35,43,.07), 0 1px 1px -1px rgba(22,35,43,.05)` | `0 1px 2px rgba(0,0,0,.5), 0 1px 1px -1px rgba(0,0,0,.4)` |
| `--elevation-segment` / `--shadow-segment` | `0 2px 6px -2px rgba(14,79,85,.2), 0 1px 2px rgba(22,35,43,.07)` | `0 2px 8px -2px rgba(0,0,0,.6), 0 1px 2px rgba(0,0,0,.4)` |
| `--elevation-halo` / `--shadow-halo` | `0 0 0 3px var(--ring-halo)` | igual |

## Reglas de estado

- PENDIENTE: `bg-warning-soft` + `text-warning-foreground`.
- EN_PROCESO: `bg-info-soft` + `text-info-foreground`.
- REALIZADO: `bg-success-soft` + `text-success-foreground`.
- ANULADA: `bg-muted` + `text-muted-foreground`.
- Destructivo: `bg-destructive-soft` + `text-destructive-strong`.
- Acento caléndula (`--accent`): solo iconos de atención y foco puntual; un solo acento de marca por pantalla.
- Los estados nunca se comunican solo por color: siempre color + texto o icono.

## Densidad y componentes

- Tablas: filas de 40 px (`h-10`), cabecera de 36 px (`h-9`) sin versalitas, celdas `text-sm` (14 px), `tabular-nums`, hover `bg-surface-container-low/70`. En escritorio la cabecera queda fija al hacer scroll (`TableHeader sticky`, compensando el padding superior de 20 px del shell). Columnas secundarias se ocultan por breakpoint (lg/xl/2xl) y la vista móvil usa tarjetas.
- `StatCard`: dos variantes. `card` (icono lineal 15 px + etiqueta, cifra 28 px en Public Sans bold) y `cell`: celda plana sin tarjeta ni sombra para tiras de métricas dentro de un solo panel con hairlines `bg-border`; cifra 26 px. En el tablero, la cifra principal de Total va a 44 px y la composición por estado se muestra como barra segmentada de 6 px.
- Tablero: un único panel de situación (Total + desglose por estado + barra de composición), lista «Últimas quejas» con la descripción como título y la banda de analítica (tira de 6 métricas + gráfica de 14 días + distribuciones + listas) debajo. `EmptyState` tiene variante `panel` (estado vacío de página) e `inline` (huecos dentro de tarjetas y gráficas).
- `FilterBar`: fila principal (búsqueda + filtros de una línea) y fila `secondary` opcional para rangos de fecha, metadatos y acciones; los controles de fecha van con etiqueta visible y ancho compacto en escritorio.
- `PageHeader`: título 24 px + descripción 14 px; sin etiqueta superior salvo `eyebrow` explícito.
- Botones: 32/38/44 px de alto según tamaño, `rounded-md`, presión con `translate-y-px`. Las acciones destructivas de cabecera (Anular queja) usan estilo outline rojo, no relleno, para no competir con la acción primaria del flujo.
- Sidebar: marca en bloque petróleo, secciones con etiqueta 11 px sin versalitas, activo `bg-primary-soft` sin punto decorativo; el cajón móvil lleva `shadow-overlay`.
- Header: barra sólida de 56 px, buscador con atajo `⌘K`, sin `backdrop-blur`.
- Fechas y folios: `font-mono` 11–13 px con `tabular-nums` en tablas, metadatos, actividades y notas de tiempo; nunca se parten en dos líneas (`whitespace-nowrap`) en el bloque de metadatos del detalle.
- Hilos del detalle: respuestas del equipo en `bg-primary-soft/35` con avatar petróleo; mensajes de la ciudadanía en `bg-surface-container-low` con avatar neutro; historial como línea de tiempo con puntos de 8 px y sin repetir la descripción cuando coincide con el título.

## Estados, carga y superficies del navegador

- Esqueletos con la forma del contenido real: `TableSkeleton` + `CardListSkeleton` en listas, `ListSkeleton` en notificaciones y últimas quejas, `PageSkeleton` en rutas diferidas, esqueletos propios en detalle, analítica y ajustes. `LoadingState` queda para modales y el mapa.
- Toasts de Sonner con tokens (`success`, `error`, `warning`, `info`) y botón de cierre heredando el color del texto.
- Mapa: en tema oscuro el mosaico de OpenStreetMap se invierte y desatura con un filtro sobre `.leaflet-tile-pane`; los controles de zoom usan `card`, `border` y `muted`.
- Paleta de comandos y modales comparten la animación de 160–180 ms solo con `opacity`/`transform`; `prefers-reduced-motion` las anula.

## Foco y accesibilidad

- WCAG 2.2 AA en claro y oscuro: 4.5:1 texto normal, 3:1 texto grande y elementos no textuales.
- Foco visible: `outline: 2px solid var(--ring)` con `outline-offset: 2px`; `:focus-visible` global.
- Enlace "Saltar al contenido" como primer elemento del shell.
- Navegación por teclado completa, modal con foco atrapado, Escape y retorno de foco.
- Targets ≥24×24 CSS px (44 px en acciones táctiles).
- `prefers-reduced-motion: reduce` anula animaciones y transiciones y fija `opacity: 1; transform: none`.
- Selección de texto en petróleo, scrollbar discreto con tokens, `caret-color` en primario.
- Responsive mobile first en 360 / 768 / 1280 sin desbordes horizontales.

Sin PWA en v1: no se crean `manifest.json` ni service worker.
