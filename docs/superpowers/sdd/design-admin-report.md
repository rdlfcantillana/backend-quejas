# Design report — admin «Línea de Quejas»

Rama: `rudolfdev`. Alcance: `admin/` (identidad visual y acabado). Sin cambios de backend, API ni contratos.

## Design Read + diales

Reading this as: **rediseño (overhaul) del panel administrativo municipal «Línea de Quejas»**, modo Operate para personal de mesa de ayuda, agentes SE y administración en triage diario; lenguaje **civic record-keeper** (petróleo profundo + caléndula sobre papel institucional, Public Sans + IBM Plex Mono, superficies de expediente con hairlines), sin gradientes decorativos ni estética SaaS genérica.

Diales: `DESIGN_VARIANCE: 3` · `MOTION_INTENSITY: 2` · `VISUAL_DENSITY: 7` (perfil A dashboard/SaaS de `project-theme-adapter`, densidad alta, movimiento mínimo de feedback).

## Sistema de tokens

Detalle completo en `admin/DESIGN.md`. Resumen:

| Familia | Claro | Oscuro |
|---|---|---|
| Fondo / tarjeta | `#eef0ea` / `#fcfdf9` | `#0c1417` / `#121d21` |
| Superficies | `#e7eae2` / `#dee2d8` / `#d3d8cc` | `#16242a` / `#1b2c33` / `#22363e` |
| Primario | `#0e4f55` (hover `#0a3d42`, soft `#dcebe9`) | `#6cc5bf` (hover `#8bd6d0`, soft `#123c40`) |
| Acento caléndula | `#c07a00` (soft `#fbecc6`) | `#e9b44c` (soft `#3d2f0d`) |
| Secundario | `#1f6b70` | `#7cc1ba` |
| Texto / muted | `#16232b` / `#4a5a56` | `#e7ece9` / `#a6b6b9` |
| Éxito / aviso / error / info | `#146c4f` / `#a35f00` / `#a1231b` / `#1a5f8a` | `#4fc796` / `#e6b055` / `#f29287` / `#86bfe6` |
| Upload/borde/input/ring | `#d5dacd` / `#879186` / `#0e4f55` | `#22343a` / `#56747c` / `#7fd2cc` |

- Radios: `sm 4 · md 6 · lg 10 · xl 12 · 2xl 16` (controles 6 px, tarjetas 10 px, hojas 16 px).
- Elevación: 3 niveles con tinte petróleo en claro y sombra+borde en oscuro; alias `shadow-xs|sm|soft|card|overlay|modal|chip|segment|halo` conservados.
- Tipografía: escala `display 52`, `headline-xl 30`, `headline-lg 24`, `headline-md 19`, `headline-sm 16`, `body-md 15`, `label-md 12`, `label-caps 11`; `tabular-nums` global en tablas; mono para fechas, CI y folios.
- Movimiento: 150 ms feedback, 200 ms superficies, solo transform/opacity; `prefers-reduced-motion` anula animaciones y transiciones.
- Base: `::selection` petróleo, scrollbar discreto con tokens, `caret-color` primario, foco `outline 2px var(--ring)` offset 2 px, sin mallas radiales (`surface-glow` ahora es plano).
- Contraste AA verificado en ambos temas: cuerpo 6.0–15.9:1, botones primario/texto 7.2–9.3:1, placeholders 7.1:1 (claro) y 8.2:1 (oscuro), bordes de input 3.2–3.4:1, acento cálido 4.8:1 (claro) / 8.8:1 (oscuro).

## Fuentes

- `@fontsource/public-sans` (400/500/600/700/800) para interfaz y marca.
- `@fontsource/ibm-plex-mono` (400/500/600) para folios, fechas y datos serializados.
- Se eliminó `@fontsource/plus-jakarta-sans`. Sin llamadas a Google Fonts.

## Cambios por superficie

- **Tokens/base (`index.css`, `main.tsx`, `index.html`, manifest)**: nueva paleta claro/oscuro, escala, radios, sombras, foco, selección, scrollbar, reduced-motion; `theme-color` `#0e4f55`, `background_color` `#eef0ea`.
- **Auth**: `LoginPage` rediseñada como panel partido petróleo/papel con titular tipográfico, bloque de roles (mesa de ayuda, agentes SE, administración) y formulario limpio sin pill-eyebrow; diálogo de recuperación y modal de cambio forzado heredan el modal afinado.
- **Shell**: sidebar con marca compacta, secciones sin versalitas, activo `primary-soft` sin punto decorativo; header sólido de 56 px con buscador «Buscar ⌘K», campana, tema y menú de cuenta; enlace «Saltar al contenido»; contenedor máximo 1500 px.
- **Dashboard**: KPI en tarjetas planas sin caja de icono (sin truncar etiquetas), tonos semánticos corregidos; analítica en grid con container queries; barras finas con pista `surface-container`; tabla de agentes integrada sin tarjeta anidada; gráfico de 14 días con línea base, cifras mono y conteo por barra.
- **Quejas**: chips y filtros compactos; barra de selección en `primary-soft`; tabla densa (filas 40 px, cabecera 36 px sin versalitas, fechas mono, columnas secundarias ocultas por breakpoint, variante tarjetas en <lg); acciones de fila y paginación alineadas.
- **Detalle de queja**: cabecera y metadatos en mono, cockpit Estado/Asignación con pasos e iconos 7 px, tarjetas `p-5`, respuestas/mensajes/historial con fechas mono y misma jerarquía.
- **Usuarios, Tipos, Plantillas, Auditoría, Notificaciones, Ajustes, Mapa, Perfil, 404**: heredan primitivos y tokens; Usuarios con CI/correo/fechas en mono y tabla adaptable; Mapa con leyenda y controles coherentes y tipografía de Leaflet sobrescrita a Public Sans.
- **Primitivos**: Button (alturas 32/38/44, presión `translate-y-px`), Input/Select/Textarea (38 px escritorio, 44 táctil, hover de borde), Badge (4 px), Card (10 px, padding 20), Table, Modal (sin blur, radios 16/12, pie `surface-container-low`), Tabs, FilterChip, SegmentedControl, StatCard, PageHeader, Empty/Error/LoadingState (tiles cuadrados, sin halos), FilterBar, Pagination, RowActionsMenu.
- **Copy**: se quitaron guiones largos en títulos de documento y placeholders de UI tocados; quedan `—` como valor vacío en helpers de datos (`lib/format`, `lib/labels`, `lib/audit`, `lib/analytics`) porque los tests fijan ese carácter.

## Verificación

- `npm test`: **194/194 pass** (se actualizaron solo aserciones de tokens visuales: paleta, radios, fuentes, manifest/theme-color).
- `npx tsc -b --noEmit`: OK.
- `npm run lint`: OK (0 warnings).
- `npm run build`: OK.
- Playwright: sin desborde horizontal (`scrollWidth - clientWidth <= 1`) en login y 11 rutas × 360/768/1280 × claro/oscuro; foco visible confirmado (`outline 2px solid rgb(14,79,85)`); con `prefers-reduced-motion: reduce` el modal no anima (`getAnimations().length === 0`).
- `impeccable detect admin/dist`: 1 hallazgo, `overused-font` `font-family:Helvetica` dentro de `MapPage-*.css` (hoja vendorizada de Leaflet). Justificado: no es tipografía propia; se sobrescribe con `.leaflet-container { font-family: var(--font-ui) !important }` en `index.css`. El barrido previo detectó `[cream-palette]` con el papel cálido inicial y se corrigió a papel institucional verde-gris (`#eef0ea`); también se corrigió `[tiny-text]` 11 px en login.
- `impeccable detect http://localhost:5199/login`: 0 hallazgos.

## Capturas (gitignored)

`docs/superpowers/sdd/screenshots/design-admin/` — 83 archivos:

- `before-*` / `after-*` por pantalla en 1280 claro y oscuro y 360 claro: login, dashboard, complaints, complaint-detail, users, types, templates (`/response-templates`), audit, notifications, settings, map.
- `after-768-*`: dashboard, complaints, complaint-detail, users, types, templates, audit, notifications, settings, map, profile; `after-768-login-dark.png`.
- `after-1280-command-palette-light.png` / `-dark.png`, `after-1280-forgot-dialog-light.png`, `after-1280-row-menu-light.png`.

## Límites conocidos

- El grafismo de marca sigue siendo el icono `Megaphone` de Lucide dentro de un bloque petróleo; no se creó un logotipo propio.
- Los formularios modales de usuarios/tipos/plantillas y el diálogo de comando conservan su estructura original (solo heredan tokens y primitivos); no se rediseñaron uno a uno.
- El tema oscuro no tiene capturas en 360 px (se verificó ausencia de overflow en 360 oscuro para todas las rutas).
- `leaflet/dist/leaflet.css` mantiene su declaración `Helvetica` en el bundle; el override del sistema es el que aplica en pantalla.
- Los valores vacíos `—` de helpers de datos se conservan para no romper contratos de tests.
