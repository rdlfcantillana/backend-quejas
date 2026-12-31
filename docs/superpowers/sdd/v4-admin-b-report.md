# v4 Admin — Reporte de tareas 9–11 y correcciones (Mapa, PWA, Command palette)

## Alcance implementado

Se implementaron los ítems 9 (Mapa), 10 (PWA), 11 (Command palette) y las correcciones solicitadas (branding de login, selector de prioridad para SUPPORT, `q` desde URL en Usuarios) del plan `docs/superpowers/plans/2026-12-31-v4-admin-completo.md`.

### 9. Mapa (`/map`, ADMIN y SUPPORT)

- Dependencias nuevas en `admin/package.json`: `leaflet@^1.9.4`, `react-leaflet@^5.0.0` (compatible con React 19) y `@types/leaflet@^1.9.23` (dev).
- `admin/src/pages/map/MapPage.tsx`:
  - Importa `leaflet/dist/leaflet.css`; `MapContainer` con centro por defecto Caracas/Venezuela `(10.48, -66.9)` y zoom 6, tiles OSM con atribución.
  - Consulta `GET /complaints` con `limit=100`, hasta 5 páginas (máximo 500 filas), deduplicando por id, con filtros de la barra: búsqueda `q` (debounce 250 ms), estado y prioridad.
  - `CircleMarker` por queja con coordenadas; color por estado (Pendiente ámbar `var(--warning)`, En proceso azul `var(--info)`, Realizado verde `var(--success)`); borde rojo (`var(--destructive)`, mayor grosor/radio) cuando está vencida. Sin imágenes externas de marcadores.
  - `Popup` con descripción truncada (90), tipo, chips de estado, prioridad y Vencida, y `Link` "Ver queja" a `/complaints/:id`.
  - Contador `N con ubicación · M sin coordenadas`, leyenda color + texto, `EmptyState` con copy "No hay quejas con ubicación en este filtro…", `LoadingState`, `ErrorState` con reintentar.
  - Contenedor `h-[70vh] min-h-[420px]`, responsive sin overflow horizontal a 360 px.
- `admin/src/lib/map.ts`: helpers puros (`hasValidCoordinates`, `splitMappedComplaints`, `mergeMappedPages`, `mapFetchPageCount`, `markerPathOptions`, constantes de centro/tiles/límites).
- Ruta `/map` protegida para `ADMIN` y `SUPPORT` en `App.tsx`; ítem de nav "Mapa" con icono `Map` de lucide y entrada `PAGE_TITLES`.
- CSS de Leaflet en `admin/src/index.css` alineado a tokens del tema (popup, atribución, contenedor), compatible con modo claro/oscuro.
- Backend CSP (`backend/src/common/security/csp.ts`): `imgSrc` ahora incluye `https:` conservando `'self'`, `data:` y `blob:`. Test unitario nuevo `backend/src/common/security/csp.spec.ts`.
  - **Nota de despliegue**: el backend en ejecución debe reiniciarse para aplicar el CSP actualizado; no se reinició en esta tarea.

### 10. PWA

- `admin/public/manifest.webmanifest`: `name` "Línea de Quejas", `short_name` "Quejas", `description`, `start_url` `/dashboard`, `scope` `/`, `display` `standalone`, `background_color` `#f7f7fb`, `theme_color` `#3730a3` (token primario índigo), iconos PNG 192x192 y 512x512 generados en `admin/public/` más `favicon.svg`.
- `admin/public/sw.js`: precache de `/` e `/index.html`; bypass total de `/api/` y `/socket.io/`; navegación network-first con fallback a `index.html` cacheado; `/assets/` stale-while-revalidate; limpieza de caches viejos y `skipWaiting`/`clients.claim`.
- Registro en `admin/src/main.tsx` solo cuando `import.meta.env.PROD && 'serviceWorker' in navigator`, en evento `load`, con `register('/sw.js')` best-effort.
- `admin/index.html`: `<link rel="manifest" href="/manifest.webmanifest">`, `<meta name="theme-color" content="#3730a3">` y `apple-touch-icon`.
- Vite copia los archivos de `public/` a `dist/` (verificado: `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`).

### 11. Command palette

- `admin/src/lib/commandPalette.ts`: helpers puros `buildPageItems`, `buildComplaintItems`, `buildUserItems`, `buildPaletteSections`, `flattenPaletteSections`, `movePaletteIndex`, `isCommandPaletteShortcut`, `normalizePaletteText`, `paletteUsersPath`.
- `admin/src/components/layout/CommandPalette.tsx`:
  - Montado desde `MainLayout`; apertura con `Ctrl/Cmd+K` global o botón en `Header` con hint `⌘K` visible en `sm+`.
  - Input `role="combobox"` con `aria-controls`, `aria-expanded`, `aria-autocomplete="list"` y `aria-activedescendant`; listado `role="listbox"` con grupos y `role="option"`/`aria-selected`.
  - Debounce 200 ms; secciones "Ir a" (páginas del rol vía `getNavSections`), "Quejas" (`GET /complaints?q=&limit=5`, ADMIN/SUPPORT) con descripción truncada y chip de estado, y "Usuarios" (`GET /users?q=&limit=5`, solo ADMIN) que navega a `/users?q=<email>`.
  - Navegación con ArrowUp/ArrowDown/Enter, mouse hover/click, cierre con Esc, backdrop o botón; focus trap con Tab; restauración de foco al botón disparador al cerrar; bloqueo de scroll del fondo; estado "Buscando…" y vacío.
- API `listComplaints`/`listUsers` aceptan opción `{ silentError?: boolean }` usada por el palette para no mostrar toasts en búsquedas.

### Correcciones

- **Branding de login**: `GET /settings` es público y `api/settings.ts` lo consulta con `silentError` y `skipAuthRefresh`; verificado en navegador que `/login` muestra "Línea de Quejas" sin toasts ni alertas de 401. `SettingsPage` carga y guarda (`PATCH /settings` autenticado) con toast "Ajustes guardados".
- **Prioridad para SUPPORT**: backend ya permite PATCH prioridad-only; verificado en Playwright con `soporte@quejas.local` en el detalle de una queja: selector presente, cambio ALTA → MEDIA con toast "Prioridad actualizada" y sin errores.
- **Usuarios `q` desde URL**: `UsersPage` lee `q` de los search params (wrapper con `useSearchParams` y remount por `key` para reiniciar paginación/búsqueda) manteniendo debounce 250 ms. Verificado desde command palette: `/users?q=soporte%40quejas.local` y campo de búsqueda precargado.

## Pruebas

- Admin (`admin/`):
  - `npm test`: **156 tests, 156 pass, 0 fail** (incluye `test/v4b-admin.test.mjs` nuevo y `ui-exports.test.mjs` actualizado a PWA v4).
  - `npx tsc -b --noEmit`: OK.
  - `npm run lint` (`oxlint --deny-warnings`): OK.
  - `npm run build`: OK.
- Backend (`backend/`):
  - `npx tsc --noEmit -p tsconfig.json`: OK.
  - `npx eslint "src/**/*.ts" "test/**/*.ts" --max-warnings=0`: OK.
  - `npx jest --silent`: **36 suites, 236 tests, 236 pass** (incluye `csp.spec.ts`).

## Verificación manual Playwright contra http://localhost:5199 (backend :4010)

- `/map` como ADMIN: 4 marcadores con coordenadas y contador `4 con ubicación · 1 sin coordenadas`; tiles OSM cargados; popup con descripción, tipo, estado, prioridad y enlace `/complaints/:id`; filtro Estado=Realizado muestra empty state; `scrollWidth === clientWidth` a 360 px y 1280 px.
- Command palette: abre con `Cmd+K` y con botón; búsqueda "bache" muestra sección Quejas con resultados y chips; ArrowDown+Enter navega a `/complaints/:id` y devuelve el foco al botón disparador; búsqueda "soporte" muestra sección Usuarios; clic navega a `/users?q=soporte%40quejas.local` con búsqueda precargada.
- PWA: `GET /manifest.webmanifest` 200 con campos esperados; `GET /sw.js` 200 con bypass de `/api/` y `/socket.io/`; sin service worker registrado en dev (registro solo PROD).
- Login: marca "Línea de Quejas" visible, sin toasts/alertas; consola solo muestra el 401 silencioso esperado de `/auth/refresh` del bootstrap sin sesión.
- Support: login `soporte@quejas.local`, nav incluye Mapa, detalle con selector de prioridad y cambio exitoso.
- Ajustes: carga de `GET /settings` y guardado con toast "Ajustes guardados".
- Capturas en `docs/superpowers/sdd/screenshots/v4b/`: `map-360.png`, `map-popup-360.png`, `map-desktop.png`, `command-palette.png`, `support-priority.png`, `login-branding.png`.

## Datos de prueba

La base local tenía 3 quejas (2 con coordenadas en Perú, 1 sin coordenadas). Para validar marcadores visibles cerca del centro por defecto se crearon 2 quejas ciudadanas adicionales vía API con coordenadas en Caracas (la base local queda con 5 quejas, 4 con coordenadas). No se modificó el seed.

## Archivos nuevos / modificados

- Nuevos: `admin/public/{manifest.webmanifest,sw.js,icon-192.png,icon-512.png}`, `admin/src/pages/map/MapPage.tsx`, `admin/src/lib/map.ts`, `admin/src/lib/commandPalette.ts`, `admin/src/components/layout/CommandPalette.tsx`, `admin/test/v4b-admin.test.mjs`, `backend/src/common/security/csp.spec.ts`, `docs/superpowers/sdd/v4-admin-b-report.md`, capturas en `docs/superpowers/sdd/screenshots/v4b/`.
- Modificados: `admin/index.html`, `admin/package.json`, `admin/package-lock.json`, `admin/src/{App.tsx,index.css,main.tsx}`, `admin/src/api/{complaints,users}.ts`, `admin/src/components/layout/{Header,MainLayout,nav-config}.tsx` (nav-config es .ts), `admin/src/pages/users/UsersPage.tsx`, `admin/test/ui-exports.test.mjs`, `backend/src/common/security/csp.ts`.
