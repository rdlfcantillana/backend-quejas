# Segunda pasada de diseño — admin «Línea de Quejas»

Rama: `rudolfdev`. Alcance: `admin/` (pulido visual y jerarquía de la identidad cívica ya existente, sin cambio de marca ni features nuevas) + este reporte. Sin cambios de backend, API, rutas, contratos ni textos de accesibilidad.

Modo: Operate, densidad 7, perfil A (dashboard/SaaS de `project-theme-adapter`). Se preservan petróleo `#0e4f55`, caléndula `#c07a00`, papel verde-gris, Public Sans + IBM Plex Mono y el tema oscuro.

## Crítica inicial (ordenada por impacto)

Evidencia: capturas `design-admin2/before-*`, DOM y estilos computados en `http://localhost:5199` (1280/360, claro/oscuro), más lectura de `DashboardPage`, `ComplaintsPage`, `ComplaintDetailPage`, `FilterBar`, `Table`, `StatCard`, `CommandPalette`, `index.css`.

### P1 — arreglado

1. **El tablero era una pila de 13 tarjetas del mismo peso.** Seis KPI de 28 px + seis tarjetas de analítica de 28 px + cinco tarjetas de contenido: 1851 px de alto, con «Total» repitiendo la suma de estados y «Últimas quejas» enterrada bajo el pliegue (y sin mostrar la descripción de la queja, solo el tipo). El color de los iconos cambiaba en cada tarjeta (ámbar, cian, rosa, petróleo, gris) sin una regla clara.
   - **Fix**: nuevo panel único de situación (`FlowPanel`): Total a 44 px con «Últimos 7 días», barra segmentada de composición por estado con etiqueta accesible, y cinco celdas `StatCard variant="cell"` (Pendientes, En proceso, Realizadas, Anuladas, Sin asignar / Mis asignadas) separadas por hairlines de 1 px. «Últimas quejas» sube al primer bloque (descripción como título, tipo · ciudadano · fecha mono, badges), ahora con «Ver bandeja» y fila completa enlazada. La analítica estrena tira compacta de 6 métricas en una sola tarjeta y rejilla editorial de 12 columnas (14 días + prioridad / tipo + agentes / sin asignar + top ciudadanos). Altura de página: 1851 → ~1540 px y el primer viewport ya muestra estado + cola reciente + inicio de analítica.
   - Los iconos de estado pasan a neutro; solo se tiñen Vencidas (si >0), Prioridad alta (si >0) y Sin asignar (si >0). La redundancia «Total vs suma» desaparece; «Anuladas» sigue en la tira de analítica porque el test `v5-admin` fija `label="Anuladas"` + `value={data.anuladas ?? 0}` + `icon={Ban}` en el mismo componente; queda como métrica secundaria pequeña (26 px), no como tarjeta protagonista.
2. **Estados de carga genéricos que no se parecían a la pantalla.** `LoadingState` (tarjeta con «avatar» y dos barras) aparecía en listas, tablero, detalle y ajustes; la tabla real llegaba después con un salto de composición.
   - **Fix**: `TableSkeleton` + `CardListSkeleton` en Quejas, Usuarios, Auditoría, Plantillas y Tipos; `ListSkeleton` en Notificaciones y Últimas quejas; esqueletos a medida en dashboard (analítica), detalle, ajustes, `PageSkeleton` como fallback de rutas diferidas y `RouteFallback` neutro. `LoadingState` se conserva para modales y Mapa (el test `v4b` exige el token en `MapPage`).
3. **Bandeja con filtros en cuatro filas irregulares.** Búsqueda sola en una fila, cuatro selects en otra, fechas sueltas en otra y el contador/exportación flotando abajo; el chip de estado y el select de estado duplicaban la misma función; en 360 el bloque de filtros medía ~490 px antes de la primera queja.
   - **Fix**: `FilterBar` gana una fila `secondary` (rango de fechas + metadatos + exportar). En Quejas la fila 1 es búsqueda + prioridad + tipo (el select de estado se oculta solo en modo «todas» porque los chips ya lo hacen; en «Mis quejas» se conserva), y la fila 2 es agente + Desde/Hasta + actualizado + exportar. Selectores con texto completo («Todos los agentes»), fechas a 128 px con etiquetas visibles. Altura del bloque: 4 filas → 2 (167 → 123 px en 1280; 427 px en 360). Auditoría recibe el mismo tratamiento: fila 1 búsquedas, fila 2 entidad + actor + fechas + contador.
4. **Tabla sin cabecera fija y descripción no clicable.** Al desplazar la bandeja o auditoría (102 registros) se perdía la cabecera; en la bandeja el único acceso a la queja era el menú de fila o el botón «Ver» en móvil.
   - **Fix**: `TableHeader sticky` (compensa el padding superior de 20 px del shell; verificado: la cabecera queda a `top: 56 px`, pegada al header) con contenedor `lg:overflow-visible`; la descripción de cada fila es ahora un enlace a `/complaints/:id` (área clicable 28 px) y en la tarjeta móvil el título «Tipo» enlaza al detalle. `TableSkeleton` reproduce filas de 40 px y cabecera con tono propio.
5. **Detalle con acciones y superficies desbalanceadas.** «Anular queja» era el botón más llamativo del primer viewport (relleno rojo), las fechas de metadatos partían «a.m.» en otra línea, respuestas del equipo y mensajes de la ciudadanía tenían el mismo aspecto (mismo fondo, mismo peso, sin avatar), el historial repetía la misma frase como título y descripción («Asignada a un agente / Asignada a un agente») y el vacío de respuestas era una frase suelta.
   - **Fix**: «Anular queja» pasa a outline destructivo (texto y borde rojos, sin relleno); metadatos en `flex-wrap` con fechas `whitespace-nowrap`; hilo diferenciado: respuestas del equipo en `bg-primary-soft/35` con avatar petróleo, mensajes ciudadanos en `bg-surface-container-low` con avatar neutro; historial compacto con puntos de 8 px y anillo de tarjeta, sin descripción duplicada; vacíos `inline` con icono; nota «Solo el agente SE asignado…» en caja informativa; coordenadas en mono; esqueleto propio.
6. **Tostadas y mapa fuera de paleta en oscuro.** Sonner con `richColors` pintaba verdes/rojos ajenos al tema; el mapa en modo oscuro mantenía el mosaico claro de OpenStreetMap y los controles de zoom blancos.
   - **Fix**: toasts con tokens (`success`, `error`, `warning`, `info`) y botón de cierre de 24 px que hereda el color del texto; en `.dark`, filtro sobre `.leaflet-tile-pane` (invierte, desatura y oscurece; los marcadores quedan intactos) y controles de zoom con `card`/`border`/`muted` y foco visible.
7. **Primitivos con deriva de sistema.** Títulos de tarjeta en tres tamaños (15, 16 y `CardTitle`), tipografía de fechas mezclada (sans en auditoría/notificaciones, mono en tablas), controles de filtro ambiguos («Todos» y «Todos» en Usuarios), `checkbox` de tabla de 20 px (bajo el mínimo de 24), selector de comandos con versalitas decorativas (`text-label-caps uppercase`) y sin la animación que sí tienen los modales.
   - **Fix**: títulos de sección unificados a `text-headline-sm` (16 px/600) en tablero, detalle, ajustes y tarjetas; fechas en mono con `tabular-nums` en tablas, actividades, notas de tiempo y metadatos; `Todos los roles` / `Todos los estados`; checkboxes de tabla a 24 px y enlaces de fila con área ≥24 (28 px); paleta con la misma animación `modal-overlay`/`modal-panel` (160–180 ms) y encabezados de grupo sin mayúsculas.

### P2 — arreglado

8. **Páginas secundarias con acabado CRUD plano.** Plantillas cortaba el extracto a mitad de palabra con `…` de JavaScript; Ajustes era una tarjeta flotante sin cabecera ni pie; Notificaciones tenía puntos de leído indistinguibles; el 404 era un `PageHeader` suelto; el cajón móvil del sidebar no llevaba elevación.
   - **Fix**: Plantillas con `line-clamp-2/3` (sin recortes a mitad de palabra), cabecera sticky y esqueleto; Ajustes con cabecera «Identidad de la entidad», cuerpo y pie de guardado con aviso; Notificaciones con anillo de no leída, fecha mono y esqueleto de lista; 404 editorial con marca, «404» en mono y CTA; sidebar móvil con `shadow-overlay`.

### Diferido / límites documentados

- **Cabecera de acciones fija en el detalle al hacer scroll**: el detalle mide ~2 100 px y las acciones de estado viven dentro de la tarjeta de flujo; se evaluó y se dejó fuera por ser un cambio de comportamiento (scroll-spy/barra fija) más que de pulido. Se compensó con jerarquía (destructivo atenuado, badges y flujo visibles en el primer viewport).
- **Barra de selección masiva flotante**: se pulió el texto (`1 seleccionada` / `2 seleccionadas`, tabular) pero no se fijó al viewport para no introducir patrones nuevos.
- **Auth**: se revisó (foco, estados de campo, visibilidad de contraseña, error con icono, layout partido); no se cambió porque ya cumplía. Las capturas `before/after-login-*` son idénticas a propósito.
- **Selector nativo de fecha**: muestra `mm/dd/yyyy` según el idioma del navegador; no se controla desde CSS/JS. sí se redujo ancho (128 px) y se mantuvieron etiquetas visibles.
- **Check nativo de tabla en oscuro**: el estado desmarcado usa el render nativo con `color-scheme: dark`; cumple contraste y tamaño (24 px), se preferió no reinventar el control.
- **Celda vacía en la tira de estados a 360 px**: la rejilla de 5 métricas en 2 columnas deja un hueco relleno con `bg-card` (sin tinte gris) para que el hairline cierre limpio.
- **«Anuladas» duplicada** (panel de situación + tira de analítica): obligada por `v5-admin.test.mjs`; se resolvió de-empleándola como celda de 26 px dentro de una tira, no como tarjeta.
- **`impeccable detect admin/dist`**: 1 hallazgo, `overused-font` `font-family:Helvetica` dentro de `MapPage-*.css` (hoja vendorizada de Leaflet). Justificado: no es tipografía propia; se sobrescribe con `.leaflet-container { font-family: var(--font-ui) !important }`. `detect http://localhost:5199/login`: 0 hallazgos.
- `RouteFallback`/`PageSkeleton`/modales conservan `LoadingState` donde el test lo exige (`MapPage`).

## Archivos tocados

- `admin/DESIGN.md` — densidad/componentes, estados de carga, toasts, mapa oscuro, hilos del detalle.
- `admin/src/index.css` — toasts Sonner por tipo + cierre 24 px; tiles y controles Leaflet en oscuro; foco de controles del mapa.
- `admin/src/components/shared/TableSkeleton.tsx` (nuevo) — `TableSkeleton`, `CardListSkeleton`, `ListSkeleton`.
- `admin/src/components/shared/PageSkeleton.tsx` (nuevo) — fallback de rutas diferidas.
- `admin/src/components/shared/EmptyState.tsx` — variante `inline`.
- `admin/src/components/shared/FilterBar.tsx` — ranura `secondary`.
- `admin/src/components/shared/RouteFallback.tsx` — esqueleto neutro sin tarjeta-formulario.
- `admin/src/components/ui/StatCard.tsx` — variante `cell`, cifras 26 px, tono neutro para iconos.
- `admin/src/components/ui/Table.tsx` — contenedor `lg:overflow-visible`, cabecera sticky `-top-5`.
- `admin/src/components/layout/MainLayout.tsx` — `PageSkeleton` en Suspense.
- `admin/src/components/layout/CommandPalette.tsx` — animación de modal, sin versalitas, transición en opciones.
- `admin/src/components/layout/Sidebar.tsx` — sombra del cajón móvil.
- `admin/src/pages/dashboard/DashboardPage.tsx` — nuevo panel de situación, Últimas quejas, analítica en rejilla, esqueletos y vacíos inline.
- `admin/src/pages/complaints/ComplaintsPage.tsx` — filtros en dos filas, tabla sticky, descripción enlazada, esqueletos, móvil.
- `admin/src/pages/complaints/ComplaintDetailPage.tsx` — acciones, metadatos, hilos, historial, vacíos, esqueleto.
- `admin/src/pages/audit/AuditPage.tsx` — filtros en dos filas, tabla sticky, fechas mono, divulgación con chevrón, esqueleto.
- `admin/src/pages/users/UsersPage.tsx` — etiquetas de filtro, tabla sticky, esqueleto, fechas mono en tarjeta.
- `admin/src/pages/notifications/NotificationsPage.tsx` — esqueleto de lista, punto de no leída, fecha mono.
- `admin/src/pages/settings/SettingsPage.tsx` — cabecera/cuerpo/pie de tarjeta y esqueleto.
- `admin/src/pages/templates/ResponseTemplatesPage.tsx` — `line-clamp`, tabla sticky, esqueleto.
- `admin/src/pages/complaint-types/ComplaintTypesPage.tsx` — tabla sticky, esqueleto.
- `admin/src/pages/NotFoundPage.tsx` — 404 editorial.
- `docs/superpowers/sdd/design-admin2-report.md` — este reporte.

No se tocaron archivos de tests: las 194 pruebas pasan sin cambios (`v5-admin` sigue encontrando `label="Anuladas"`, `value={data.anuladas ?? 0}`, `value={stats?.porEstado?.ANULADA ?? 0}`, `icon={Ban}`; `status-flow` conserva `'Aún no hay respuestas para esta queja.'`).

## Verificación

- `npm test`: **194/194 pass**.
- `npx tsc -b --noEmit`: OK (exit 0).
- `npm run lint`: OK (0 warnings, oxlint `--deny-warnings`).
- `npm run build`: OK (Vite 8 + Tailwind 4).
- Playwright (`chromium`, `http://localhost:5199`, API `:4010`):
  - **Overflow**: 0 desbordes horizontales (`scrollWidth - clientWidth <= 1`) en 12 rutas × 360/768/1280 × claro/oscuro (72 combinaciones), incluyendo `/ruta-inexistente`.
  - **Contraste**: script sobre nodos de texto visibles (composición de fondos alfa, umbral 4.5:1 / 3:1 para texto grande) en 8 rutas × claro/oscuro: **0 hallazgos**. Tokens sin cambios de valor.
  - **Targets**: 0 controles <24 px en escritorio (8 rutas × 2 temas) y en 360 (tablero, quejas, detalle). Checkboxes de tabla y cierre de toast a 24 px; enlaces de fila a 28 px.
  - **Foco**: primer Tab en login `outline solid 2px rgb(14, 79, 85)` offset 2 px; Tab en shell aterriza en «Dashboard» con el mismo anillo.
  - **Movimiento reducido**: con `prefers-reduced-motion: reduce`, `document.getAnimations()` vacío al abrir la paleta de comandos (animación anulada).
  - **Consola**: sin errores de página; los únicos 401 son el intento de refresh de sesión previo al login (preexistente).
  - **Extra**: cabecera sticky verificada en `/audit` (queda a `top: 56 px` tras scroll de 400 px); mapa oscuro con mosaico filtrado y zoom en tokens.
- `impeccable detect admin/dist`: 1 hallazgo justificado (Helvetica vendorizado de Leaflet). `impeccable detect http://localhost:5199/login`: 0 hallazgos.

## Capturas (gitignored)

Directorio `docs/superpowers/sdd/screenshots/design-admin2/`: **88 archivos** (44 `before-*` + 44 `after-*`), tomadas con Playwright en 1280×900 y 360×900.

- **Tablero**: `dashboard` claro y oscuro 1280 + claro y oscuro 360.
- **Bandeja**: `complaints` claro/oscuro 1280 y 360 (con filas), `complaints-empty` claro/oscuro 1280 y claro 360, `complaints-skeleton` claro 1280, `row-menu` claro/oscuro 1280.
- **Detalle**: `detail` claro/oscuro 1280 y 360, `detail-dialog` claro 1280 y 360.
- **Secundarias**: `notifications` claro/oscuro 1280, `audit` claro/oscuro 1280, `settings` claro/oscuro 1280, `users` claro/oscuro 1280, `templates` claro/oscuro 1280, `types` claro/oscuro 1280, `map` claro/oscuro 1280, `notfound` claro 1280, `login` claro/oscuro 1280 y claro 360.
- **Interacción**: `toast` claro 1280, `palette` y `palette-query` claro/oscuro 1280, `drawer` claro 360.
