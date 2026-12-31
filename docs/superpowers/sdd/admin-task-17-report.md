# Admin Task 17 — Verificación final y recorrido en navegador

**STATUS:** PASS

## Verificación estática

Ejecutado en `admin/`:

```bash
npx tsc -b --noEmit          # OK, sin salida
npm run lint                 # oxlint --deny-warnings, OK
npm test                     # 90 tests, 90 pass, 0 fail
npm run build                # tsc -b && vite build, OK sin warnings
```

- `node --test "test/*.test.mjs"`: 90/90 en verde, incluyendo `no-hex`, `tokens`,
  `scaffold`, contratos de API, páginas y lógica pura.
- Se corrigió el warning de Vite `configLoader: 'native'` por `__dirname` cambiando
  `vite.config.ts` a `import.meta.dirname` y actualizando la aserción de
  `test/scaffold.test.mjs`. Build posterior sin warnings.

## Arranque local contra backend

- Backend NestJS en `http://localhost:4010` con:
  `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas JWT_SECRET=0123456789abcdef0123456789abcdef PORT=4010 NODE_ENV=development FRONTEND_URL=http://localhost:5173 node dist/src/main.js`
- Admin Vite en `http://localhost:5190` (puerto 5173 ocupado; proxy `/api` a 4010).
- `curl -s http://localhost:5190/api/v1/health`:
  `{"success":true,"message":"Operación realizada correctamente","data":{"status":"ok","database":"connected","timestamp":"..."}}`
- Ambos servidores detenidos al terminar la tarea.

## Recorrido funcional (Playwright MCP)

1. **Login de las 3 cuentas + ciudadano**
   - ADMIN `admin@quejas.local` → `/dashboard`; sidebar: Dashboard, Quejas, Tipos de queja, Usuarios, Mi perfil.
   - SUPPORT `soporte@quejas.local` → `/dashboard`; sidebar: Dashboard, Quejas, Mi perfil.
   - SE `se@quejas.local` → `/my-complaints`; sidebar: Dashboard, Mis quejas, Mi perfil.
   - CIUDADANO `ciudadano@quejas.local` → permanece en `/login` con alerta `"Solo personal autorizado"`.
2. **Dashboard admin**
   - 5 tarjetas (`Total`, `Pendientes`, `En proceso`, `Realizadas`, `Sin asignar`) con números y
     sección `Últimas quejas`.
   - Polling verificado con `page.on('request')`: dos llamadas a `/api/v1/complaints/stats`,
     la segunda a los ~29.5 s de la primera (intervalo configurado 30 s).
3. **Bandeja admin/soporte**
   - Búsqueda con debounce: escribir `task17 numero 21` con `pressSequentially` emitió una sola
     petición `GET /complaints?page=1&limit=20&q=task17+numero+21` y filtró a 1 fila.
   - Chips con conteo: `Todas (22)`, `Pendientes (22)`, `En proceso (0)`, `Realizadas (0)`.
   - Filtros de estado (`status=PENDIENTE`), tipo (vacío → estado vacío `"No hay quejas"`),
     asignado (opciones cargadas con `Agente SE`).
   - Paginación: 22 quejas → página 1 con 20 filas, página 2 con 2 filas, request
     `?page=2&limit=20`.
   - Asignar a Agente SE, desasignar y eliminar (solo ADMIN): verificado en UI y requests.
   - Menú de fila de SUPPORT no incluye `Eliminar`; sí `Ver` y `Asignar`.
4. **Detalle**
   - ADMIN: transición `Pendiente → En proceso` vía select, respuesta enviada y visible,
     enlace `Ver en OpenStreetMap` apunta a `https://www.openstreetmap.org/?mlat=-17.7833&mlon=-63.1821#map=17/...`
     con `target="_blank"`.
   - SE sobre queja propia asignada: botones `Iniciar atención` y luego
     `Marcar como realizado`; estado final `Realizado`.
   - SE sobre queja ajena: `"No encontramos esa queja"`.
5. **Usuarios (ADMIN)**
   - Crear empleado con contraseña generada (16 caracteres), editar nombre/rol,
     desactivar, eliminar, filtrar `Eliminados`, restaurar (vuelve a `Activo`).
   - 409 de Agente SE con queja abierta al cambiar rol: alerta
     `"No se puede completar: este agente tiene 1 queja(s) abierta(s). Reasígnalas antes de continuar."`
     con enlace `Ver quejas del agente` (`/complaints?assignedToId=<seId>`), que abre la bandeja
     filtrada por ese agente.
6. **Tipos de queja (ADMIN)**
   - Crear, renombrar, desactivar, reactivar y eliminar tipo nuevo.
   - Eliminar `Agua` (con quejas) devuelve 409 y muestra
     `"El tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo."`.
7. **Perfil**
   - Cuenta desechable creada con contraseña generada; primer login fuerza `Cambia tu contraseña`,
     cambio de contraseña → `/dashboard`, edición de nombre en `/profile`, logout y re-login
     con la nueva contraseña → `/dashboard` mostrando el nombre actualizado.
8. **Sesión**
   - Recarga en `/dashboard` restaura la sesión con `POST /api/v1/auth/refresh` (una sola vez)
     y permanece en `/dashboard`.
   - `localStorage.getItem('ql-auth')` solo contiene `{ user }`, sin `accessToken` ni `refreshToken`.
   - `context.clearCookies()` + navegar a `/dashboard` → `/login` con un único `POST /auth/refresh`
     fallido, sin bucle.
9. **Consola**
   - Sin errores JavaScript. Únicos errores de consola: respuestas HTTP esperadas 401 de
     `/auth/refresh` sin cookie y 409 de los flujos de conflicto.
   - Ningún mensaje de consola contiene `Bearer`, `eyJ`, `refreshToken` ni `accessToken`.

## Responsive, temas, movimiento y teclado

- **Responsive:** `document.documentElement.scrollWidth <= window.innerWidth` en
  360×800, 768×1024 y 1280×800 para `/login`, `/dashboard`, `/complaints`,
  `/complaints/:id`, `/users`, `/complaint-types` y `/profile`. Sin desbordes.
- **Capturas:** 42 capturas (7 rutas × 3 anchos × claro/oscuro) en
  `docs/superpowers/sdd/screenshots/task17/`.
- **Tema oscuro:** `ThemeToggle` claro → oscuro guarda `ql-theme` con `mode: "dark"` y
  `background-color` `rgb(11, 13, 22)`; tras recargar, `html.dark` está aplicado ya en
  `domcontentloaded` (sin destello claro) y persiste el fondo oscuro.
- **Sistema oscuro:** con modo `system` y `browser_emulate_media({ colorScheme: 'dark' })`
  el fondo computado es `rgb(11, 13, 22)`.
- **Reduced motion:** con `browser_emulate_media({ reducedMotion: 'reduce' })`,
  `.modal-panel` tiene `animationName: none` y `.skeleton` (forzado con API retrasada) también
  `animationName: none`.
- **Teclado en `/complaints`:**
  - 25 paradas con Tab: todas con `:focus-visible`, `outline-style: solid`, `outline-width: 2px`.
  - `AssignModal` abierto con Enter desde el menú de acciones: foco inicial en el primer control
    del modal, Tab atrapado dentro del modal (15 paradas), Escape cierra y el foco vuelve al
    botón disparador `Acciones para queja de Ciudadano Demo`.
  - Con POST de tipo de queja retrasado artificialmente, `Meta+Enter` envía una vez, el botón
    queda `aria-busy="true"` y `Meta+Enter`/`Control+Enter` repetidos no duplican el request
    (1 POST total).

## Defectos encontrados y corregidos

1. **Foco perdido al cerrar modal abierto desde `RowActionsMenu`:**
   al abrir `AssignModal` con Enter desde el menú de acciones, el menú se desmontaba antes de
   que el `Modal` capturara el foco y al cerrar con Escape el foco quedaba en `body`.
   Corregido en `admin/src/components/shared/RowActionsMenu.tsx` devolviendo el foco al
   trigger antes de ejecutar la acción. Re-verificado: el foco vuelve al botón disparador.
2. **Warning de build de Vite por `__dirname`:**
   corregido usando `import.meta.dirname` en `vite.config.ts` y actualizando
   `test/scaffold.test.mjs`.

## Detector de diseño (`impeccable detect admin/dist`)

Comando ejecutado sobre build recién hecho:

```bash
~/.config/opencode/skills/impeccable/scripts/impeccable detect admin/dist
```

Resultado: 1 hallazgo, `[overused-font] font-family: Plus Jakarta Sans`.

**Justificación:** el plan (Global Constraints) y el spec fijan
`@fontsource/plus-jakarta-sans` como tipografía de marca e imponen su presencia vía
`test/tokens.test.mjs`; cambiarla contradice el stack y el sistema de diseño aprobado.
No hay otros hallazgos en el escaneo de `admin/dist`.

## Archivos de verificación

- Capturas: `docs/superpowers/sdd/screenshots/task17/` (42 PNG).
- Reporte: `docs/superpowers/sdd/admin-task-17-report.md`.

## Concerns

- El detector en modo dist solo ejecuta reglas regex sobre CSS/JS (no renderiza página);
  el hallazgo de fuente está justificado por el spec.
- El recorrido dejó datos de prueba en la base local de desarrollo (quejas y usuarios
  `task17`/`perfil.task17`), como en tareas previas; los servidores iniciados fueron detenidos.
