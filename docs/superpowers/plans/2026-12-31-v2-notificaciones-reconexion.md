# v2 pulido: notificaciones, reconexión de socket y CI — Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Campana/tab de notificaciones en admin y app, reconexión de socket con token renovado, CI en el repo y limpieza de datos locales de prueba.

**Spec:** ../../specs/2026-12-30-plataforma-quejas-design.md (§6.6, §15)

## Global Constraints
- Español LATAM en copy y errores; sin loguear tokens; no romper contrato REST.
- Tokens solo en memoria (admin) / AsyncStorage (app) como ya está.
- Tests: `npm test` (admin node --test; app node --test; backend jest) deben quedar verdes; tsc/lint/build admin limpios.
- A11y: labels en controles nuevos, foco visible, targets ≥44 en app, ≥24 en admin.

## Task A (admin): campana de notificaciones + reconexión de socket
- `admin/src/api/notifications.ts`: `listNotifications({page,limit})` (GET /notifications → `{data,meta}`), `markNotificationRead(id)` (PATCH /notifications/:id/read), `markAllNotificationsRead()` (PATCH /notifications/read-all). Nota: el backend envuelve el item individual como `{data}` (TransformInterceptor) — leer la respuesta real del backend (`backend/src/modules/notifications/*`) y desenvolver correctamente.
- `NotificationBell` en `Header`: botón con icono `Bell` + badge de no leídas (texto accesible "N notificaciones sin leer"), popover/panel con últimas 10 (mensaje, fecha relativa/formatDate, punto no leída), "Marcar todas como leídas", click en una marca leída. Query key `['notifications']`, `refetchInterval: 60_000` de respaldo; invalidar por socket en `notification.created`.
- `realtime.ts`: en `connect_error` cuyo mensaje indique token inválido/expirado/no autorizado, llamar `refreshAccessToken()` (single-flight existente) y reintentar `socket.connect()`; máximo unos intentos por minuto para no hacer bucle; no tocar el flujo 401 HTTP existente. Test puro del clasificador de error (`isAuthSocketError(message)`) y del mapper de eventos actualizado (`notification.created` → `[['notifications']]`).
- Indicador de estado: `Header` muestra punto discreto "Sin conexión en vivo" cuando el socket está desconectado (aria-live).
- Tests: node --test para `isAuthSocketError` y mapeo; los 96 existentes verdes. `tsc -b --noEmit`, `lint`, `build`.

## Task B (Expo): tab de notificaciones + reconexión de socket
- `src/api/notifications.js`: `getNotifications({page,limit})` (GET /notifications → `{items, meta}`), `markNotificationRead(id)`, `markAllNotificationsRead()`. Revisar backend para el wrap `{data}` del item.
- `src/screens/NotificationsScreen.jsx`: lista con pull-to-refresh, estados carga/error/vacío ("No tienes notificaciones"), item con mensaje, fecha (`formatDate`), indicador de no leída, tap marca leída, botón "Marcar todas como leídas" cuando hay no leídas. Suscripción `notification.created` → recarga silenciosa si enfocada.
- `HomeTabs`: 4ta tab "Avisos" (icono `notifications`) con `tabBarBadge` = nº no leídas (oculto si 0). Hook `useUnreadNotifications` que consulta `GET /notifications?page=1&limit=1` y lee `meta.total`? — mejor `GET /notifications` y contar `read === false` de la página (revisar backend: list devuelve paginado; usar `limit=50` y contar). Suscripción socket + `useIsFocused`/foco de app para refrescar el contador.
- `realtime.js`: opción `onAuthError` provista por AuthContext: en `connect_error` con mensaje de auth, llamar `refresh()` del contexto y reconectar con el token nuevo; limite de intentos.
- Tests puros: `isAuthSocketError` y clasificador de eventos (ya existe classify; extender si hace falta). `npm test` verde; `npx expo export --platform web` OK (con `EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 --clear`).
- `app.json`/README: documentar que el mapa Android requiere `android.config.googleMaps.apiKey`.

## Task C (repo backend-quejas): CI
- `.github/workflows/ci.yml`: job backend (mysql:8 service `quejas_test`, `npm ci`, `prisma validate`, `prisma migrate deploy`, `npm run lint`, `tsc --noEmit`, `jest`, e2e con `quejas_test`); job admin (`npm ci`, `npm test`, `lint`, `build`).
- Nota: Playwright E2E completos siguen siendo manuales (MCP); no se inventa suite en CI.

## Task D (controlador): limpieza de datos locales de prueba y verificación final
- Borrar de la DB local las quejas con descripción `Prueba E2E%`, `RT %`, `RT2 %` y sus respuestas/notificaciones.
- Playwright: verificar campana admin (asignación → SE ve badge; marcar leída), tab Avisos en app (respuesta → badge; abrir marca leída), reconexión (reiniciar API y ver que ambos clientes reconectan).
