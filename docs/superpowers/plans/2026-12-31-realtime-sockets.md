# Realtime por WebSocket (v2) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Propagar en tiempo real (WebSocket) los cambios de quejas, respuestas y notificaciones al panel admin y a la app Expo, reemplazando el polling como mecanismo principal.

**Architecture:** Gateway Socket.IO en NestJS (mismo puerto que la API, path `/socket.io`). Handshake autenticado con el access JWT (15 min) vía `handshake.auth.token`. Rooms: `user:<userId>` (todos) y `staff` (ADMIN/SUPPORT). Emisión desde `RealtimeService` (@Global) llamada por ComplaintsService y NotificationsService. Clientes: admin (React Query invalidation por evento) y Expo (refetch de pantallas suscritas). Polling queda como respaldo con intervalo largo.

**Tech Stack:** NestJS 11, `@nestjs/websockets` 11 + `@nestjs/platform-socket.io` 11 + `socket.io` 4.7.x, `socket.io-client` 4.7.x en admin y Expo; Vite proxy `/socket.io` con `ws: true`.

**Spec:** ../../specs/2026-12-30-plataforma-quejas-design.md

## Global Constraints

- Español LATAM en mensajes; sin romper REST existente ni el contrato de respuestas.
- Gateway sin auth obligatoria = rechazar conexión (validar JWT con `JwtService` + recargar usuario en BD; rechazar `deletedAt`, `isActive=false`, `mustChangePassword=true`).
- Rooms estrictas: `user:<id>` solo para eventos de ese usuario; `staff` (ADMIN, SUPPORT) para eventos del dominio.
- Eventos servidor→cliente: `complaint.created`, `complaint.updated`, `complaint.response.created`, `complaint-type.changed`, `notification.created`. Payload mínimo `{ event, at, ...campos }`.
- No loguear tokens. No exponer `passwordHash`.
- Polling queda como respaldo: admin sube `refetchInterval` a 60_000 en listas/dashboard/detalle; app mantiene refetch al enfocar.

## Eventos y payloads

| Evento | Emitido a | Payload |
|---|---|---|
| `complaint.created` | `staff` | `{ event, at, complaint: ComplaintListItem }` |
| `complaint.updated` | `staff` + `user:<createdById>` + `user:<prevAssigneeId>` + `user:<newAssigneeId>` | `{ event, at, complaintId, status?, assignedToId?, deleted? }` |
| `complaint.response.created` | `staff` + `user:<createdById>` + `user:<assigneeId>` | `{ event, at, complaintId, response: ComplaintResponseItem }` |
| `complaint-type.changed` | `staff` | `{ event, at, typeId, action: 'created'\|'updated'\|'deleted' }` |
| `notification.created` | `user:<userId>` | `{ event, at, notification: { id, complaintId, message, createdAt } }` |

## Task 1 (backend): Gateway + RealtimeService + wiring + tests

**Files:** `backend/src/modules/realtime/{realtime.module.ts, realtime.gateway.ts, realtime.service.ts, realtime.types.ts}`, specs; wiring en `complaints.service.ts`, `complaints.types.ts controller` (tipos), `notifications.service.ts`; `app.module.ts`; deps en `package.json`; e2e `backend/test/realtime.e2e-spec.ts`.

**Produces:**
- `RealtimeService` (@Global, exporta): `emitToStaff(event, payload)`, `emitToUser(userId, event, payload)`, `emitToUsers(userIds[], event, payload)`. Nunca lanza si el servidor socket no está inicializado (catch + Logger.warn).
- `RealtimeGateway` `@WebSocketGateway({ cors: { origin: orígenes de FRONTEND_URL/ADMIN_ORIGINS }, transports: ['websocket','polling'] })`: en `handleConnection` valida `client.handshake.auth?.token` (Bearer o crudo) con `JwtService.verifyAsync`, carga usuario (`User` no deleted, `isActive`, `mustChangePassword=false`), si falla `client.disconnect(true)`. Si ok: `client.join('user:'+id)`; si rol ADMIN o SUPPORT: `client.join('staff')`. Adjunta `client.data.user = { id, role }`.
- Wiring: `create` → `complaint.created` a staff; `assign`/`unassign`/`changeStatus`/`remove` → `complaint.updated` (campos cambiados; `deleted: true` en remove) a staff + usuarios afectados; `addResponse` → `complaint.response.created`; tipos CRUD → `complaint-type.changed`; `NotificationsService.create` → `notification.created` a `user:<userId>` (tomar id de la fila creada, devolverlo).
- Tests unitarios: `RealtimeGateway` rechaza sin token/inválido/mustChangePassword/deleted, une rooms correctas; `RealtimeService` no lanza sin server; specs de complaints verifican llamadas al realtime.
- E2E con `socket.io-client` (devDep): app real en puerto efímero; cliente ciudadano y cliente admin conectados; ciudadano crea queja → admin recibe `complaint.created` < 2 s; soporte asigna → SE recibe `complaint.updated`; SE responde → ciudadano recibe `complaint.response.created` con `response.response`; conexión sin token/rechazada.

**Verificación:** `npx tsc --noEmit -p tsconfig.json`, `npx eslint "src/**/*.ts" "test/**/*.ts" --max-warnings=0`, `npx jest --silent`, e2e completo config `test/jest-e2e.json` con `quejas_test`.

## Task 2 (admin): socket.io-client + invalidación de queries

**Files:** `admin/src/api/realtime.ts` (nuevo), `admin/src/api/realtimeEvents.ts` (mapeo puro evento → query keys), `admin/test/realtime.test.mjs`, `admin/src/App.tsx` (hook de conexión dentro de QueryClientProvider), `admin/vite.config.ts` (proxy `/socket.io` con `ws: true` al mismo target que `/api`), `admin/package.json` (dep `socket.io-client` ^4.7.5), `admin/src/pages/**` (refetchInterval 60_000), `admin/README.md`.

**Produces:**
- `eventToQueryKeys(event): string[][]` puro: `complaint.created`/`complaint.updated`/`complaint.response.created` → `[['complaints'], ['complaint'], ['dashboard'], ['stats']]`; `complaint-type.changed` → `[['complaint-types']]`; `notification.created` → `[['notifications']]` (o `[]` si no aplica). (Ajustar a las query keys reales del admin; revisar `admin/src/pages/**` y `api/*`.)
- `connectRealtime({ getToken, queryClient }): { disconnect }` usa `io(window.location.origin, { path: '/socket.io', auth: cb => ({ token: getToken() }), transports: ['websocket','polling'], reconnection: true })`; en cada evento del catálogo llama `queryClient.invalidateQueries({ queryKey })`; `auth` callback usa el accessToken actual (zustand).
- Hook de conexión en `App.tsx`: solo cuando hay `accessToken`; desconectar en logout; `reconnectionAttempts: Infinity`, backoff.

**Tests:** `node --test` del mapeo de eventos; `tsc -b --noEmit`, `lint`, `build`.

## Task 3 (Expo): socket.io-client + refetch por evento

**Files:** `complaints-line/src/api/realtime.js` (nuevo), `complaints-line/src/lib/realtimeEvents.js` (puro: `classifyRealtimeEvent(event)` → `'complaints' | 'responses' | 'none'`), `complaints-line/test/realtimeEvents.test.mjs`, `complaints-line/src/context/AuthContext.jsx` (conectar/desconectar), `complaints-line/src/screens/HomeScreen.jsx`, `complaints-line/src/screens/ResponsesScreen.jsx` (suscripción + refetch), `complaints-line/package.json` (dep `socket.io-client` ^4.7.5).

**Produces:**
- `connectRealtime(token)` / `disconnectRealtime()` / `subscribeRealtime(event, handler)`; URL derivada de `API_BASE_URL` quitando `/api/v1` (p. ej. `http://localhost:4010`), `{ path: '/socket.io', auth: { token }, transports: ['websocket'], reconnection: true }`; reconectar al cambiar token (llamar `connectRealtime` de nuevo desde `applySession`/refresh).
- Pantallas: al recibir `complaint.created`/`complaint.updated` recargar HomeScreen si está enfocada (o marcar para recargar al enfocar); `complaint.response.created` recargar ResponsesScreen. Recarga silenciosa (sin spinner de primera carga).
- Tests puros de `classifyRealtimeEvent`; `npm test` verde; `npx expo export --platform web` OK.

## Verificación integral (controlador)

1. Rebuild y reinicio: API `PORT=4010` con `FRONTEND_URL=http://localhost:5199,http://localhost:8090`; admin dev 5199 (proxy `/socket.io` ws); re-export web app y servir 8090.
2. Playwright dos contextos: ciudadano crea queja en 8090 → el inbox de soporte en 5199 la muestra en < 3 s sin recargar; SE asigna/atiende/responde → pantalla Respuestas del ciudadano en 8090 muestra la respuesta en < 3 s sin cambiar de tab ni recargar; detalle de soporte pasa a En proceso < 3 s; sin errores de consola.
3. Actualizar spec (quitar "No Socket.IO" de §3 y añadir §15 Realtime), spec/plan/ledger commiteados.
