# v3 funciones (quick wins prioridad 1–3) — Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Contador de no leídas, reabrir queja, historial de estados, mensajes del ciudadano, calificación, analítica y export CSV. Todo sobre la rama `rudolfdev` en ambos repos (backend-quejas y complaints-line).

**Spec base:** ../../specs/2026-12-30-plataforma-quejas-design.md
**Branch:** `rudolfdev` (creada desde `develop`). Commits y push a `origin rudolfdev`.

## Global Constraints
- Español LATAM, sin filtración de `passwordHash`, sin tokens en logs.
- Envelope `{success,message,data?,meta?}`; errores `{success:false,message,error:{code,fields?}}`.
- Tests verdes en las tres piezas (backend jest unit + e2e `quejas_test`; admin node --test + tsc/lint/build; app node --test + expo export web).
- Realtime: eventos nuevos con payload mínimo; clientes admin/app actualizan sin recargar.
- No romper contratos existentes.

## Modelo (migración Prisma nueva)
```prisma
model Complaint {
  // nuevos campos
  ratingInt? rating Int?
  ratingComment String? @db.Text
  ratedAt DateTime?
  resolvedAt DateTime?
  reopenedCount Int @default(false) // @default(0)
  messages ComplaintMessage[]
}
model ComplaintMessage {
  id String @id @default(uuid())
  complaintId String; complaint Complaint @relation(...)
  authorId String; author User @relation(...)
  body String @db.Text
  createdAt DateTime @default(now())
  @@index([complaintId]) @@map("complaint_messages")
}
```
(nombres de campo exactos: `rating`, `ratingComment`, `ratedAt`, `resolvedAt`, `reopenedCount`; `ComplaintMessage.body`.)

## API nueva (backend, `/api/v1`)
| Método | Ruta | Roles | Contrato |
|---|---|---|---|
| GET | `/notifications/unread-count` | auth | `{ data: { count: number } }` (`count` de notificaciones propias no leídas) |
| POST | `/complaints/:id/reopen` | CIUDADANO dueño | Solo si `status === REALIZADO` (si no, 409 `Solo puedes reabrir una queja marcada como realizada`; si no es suya, 404). Pasa a `EN_PROCESO`, `resolvedAt = null`, `reopenedCount += 1`, audit `complaint.reopen`, emite `complaint.updated` (staff + dueño + asignado), notifica al asignado si existe (`El ciudadano reabrió la queja.`). Devuelve el detalle agregado (`ComplaintDetail` incluye `rating`, `ratingComment`, `ratedAt`, `resolvedAt`, `reopenedCount`). |
| GET | `/complaints/:id/history` | ADMIN, SUPPORT, SE asignado, CIUDADANO dueño | Array de `{ id, action, actor: { id, name, lastname } \| null, details: object \| null, createdAt }` de `AuditLog` (`entityType='Complaint'`, `entityId=id`), orden `createdAt asc`. |
| POST | `/complaints/:id/messages` | CIUDADANO dueño | `{ body: 1..2000 }`. Crea `ComplaintMessage`; audit `complaint.message`; emite `complaint.message.created` a staff + dueño + asignado; notifica al asignado si existe (`Nuevo mensaje del ciudadano en la queja.`). Devuelve `{ id, body, author: { id, name, lastname }, createdAt }`. |
| GET | `/complaints/:id/messages` | ADMIN, SUPPORT, SE asignado, CIUDADANO dueño | Array `{ id, body, author: { id, name, lastname }, createdAt }` orden `createdAt asc`. |
| POST | `/complaints/:id/rating` | CIUDADANO dueño | `{ rating: int 1..5, comment?: string ≤500 }`. Solo si `status === REALIZADO` (409 `Solo puedes calificar una queja resuelta`); si ya calificada 409 `Ya calificaste esta queja`. Setea `rating`, `ratingComment`, `ratedAt`; audit `complaint.rating`; emite `complaint.updated` (staff). Devuelve detalle. |
| GET | `/complaints/export` | ADMIN, SUPPORT | CSV (`text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="quejas-YYYYMMDD-HHmm.csv"`), BOM UTF-8, encabezados `id,descripcion,tipo,estado,ciudadano,ci,creada,asignada,cerrada,calificacion,reabierta_veces`. Mismos filtros que `GET /complaints` (`status`, `typeId`, `assignedToId`, `q`, `from`, `to`); máx 5000 filas; celdas escapadas (comillas dobladas) y sin saltos de línea crudos (reemplazar por espacio). Usar `@Res()` directo. |
| GET | `/complaints/analytics` | ADMIN, SUPPORT | `{ total, porEstado: { PENDIENTE, EN_PROCESO, REALIZADO }, porTipo: [{ id, name, count }], promedioResolucionHoras: number \| null, promedioCalificacion: number \| null, totalCalificadas: number, reabiertas: number, porAgente: [{ id, name, lastname, asignadas, resueltas }], serieUltimos14Dias: [{ date: 'YYYY-MM-DD', count }] }`. `promedioResolucionHoras` = promedio `(resolvedAt - createdAt)` en horas de las REALIZADO no borradas (2 decimales). `porAgente` solo usuarios SE con asignadas>0; `asignadas` = quejas no borradas asignadas a ese SE; `resueltas` = de las suyas en REALIZADO. |

- `changeStatus`: al pasar a `REALIZADO` setea `resolvedAt = now()`; al salir de `REALIZADO` (admin) lo limpia a null.
- Evento socket nuevo: `complaint.message.created` payload `{ event, at, complaintId, message: { id, body, author: { id, name, lastname }, createdAt } }`.
- `ComplaintDetail` y `ComplaintListItem` agregan `rating`, `ratingComment`, `ratedAt`, `resolvedAt`, `reopenedCount` (lista puede incluirlos; cuesta poco).
- Tests: unit para reopen/rating/messages/history/analytics/export/unread-count y rutas e2e; actualizar e2e existentes si cambia la forma.

## Admin
- `api/notifications.ts`: `getUnreadCount()` → `/notifications/unread-count` → `data.count`. La campana usa ese número para el badge (query `['notifications-unread']`, `refetchInterval: 60_000`, invalidar con `notification.created` y al marcar leídas). Panel sigue listando `listNotifications({limit:10})`.
- Eventos: `complaint.message.created` → invalidar `['complaint']` (mapea a `[['complaint']]`); `complaint.*` también invalida `['analytics']`.
- `ComplaintDetailPage`: sección **Historial** (timeline de `GET /complaints/:id/history` con etiqueta por acción: `complaint.status` → "Estado cambiado", `complaint.assign` → "Asignada", `complaint.unassign`, `complaint.reopen` → "Reabierta por el ciudadano", `complaint.message` → "Mensaje del ciudadano", `complaint.rating` → "Calificación", `complaint.delete`, `complaint.response`; actor y fecha), sección **Mensajes del ciudadano** (`GET /complaints/:id/messages`, vacío → texto), y bloque **Calificación** si `rating != null` (estrellas + comentario). Query keys `['complaint', id, 'history']`, `['complaint', id, 'messages']`.
- `DashboardPage`: sección **Analítica** (`['analytics']`): 3 tarjetas KPI (promedio de resolución en horas, calificación promedio `X.X / 5 (N)`, quejas reabiertas), barras por tipo, tabla por agente, mini-barras de 14 días. Sin librerías de gráficos (CSS puro). `refetchInterval: 60_000`.
- `ComplaintsPage`: filtros de fecha `from`/`to` (inputs date) en el FilterBar, y botón **Exportar CSV** que descarga blob autenticado (`apiClient.get('/complaints/export', { params, responseType: 'blob' })`) con nombre `quejas-YYYYMMDD.csv`.
- Tests: mapeo de eventos actualizado, helpers puros de formato (horas, estrellas, csv filename), strings/estructura de las páginas nuevas en tests de contrato; `npm test`, `tsc -b --noEmit`, `lint`, `build`.

## App Expo
- `api/notifications.js`: `getUnreadCount()` (data.count). Badge de la tab Avisos usa `unread-count` (refetch on focus + socket `notification.created`), quitar conteo por página 50.
- Queja `REALIZADO`:
  - Botón **Reabrir queja** (confirmación) → `POST /complaints/:id/reopen` → recarga lista + aviso "Queja reabierta".
  - Sin calificación (`rating == null`): botón **Calificar** → modal 1–5 estrellas tocables (`accessibilityRole="button"`, label "Calificar con N estrellas") + comentario opcional → `POST /complaints/:id/rating` → recarga + "Gracias por tu calificación". Si `rating != null`: texto "Tu calificación: N/5".
  - Botón **Comentar** → modal multilínea (max 2000) → `POST /complaints/:id/messages` → recarga mensajes + "Comentario enviado".
- Tarjeta expandida muestra: mensajes del ciudadano (`GET /complaints/:id/messages`, solo al expandir; texto, fecha) y el bloque de calificación/reabrir.
- `api/complaints.js`: `reopenComplaint(id)`, `rateComplaint(id, { rating, comment })`, `getComplaintMessages(id)`, `createComplaintMessage(id, { body })`.
- Tests puros: validación rating (1..5), mensaje (1..2000), estrellas label, mapeo de eventos (message.created → 'none' o clase definida). `npm test` verde; `expo export` web OK (EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 --clear).

## Verificación final (controlador)
- tsc/eslint/jest unit+e2e; admin tests/tsc/lint/build; app tests + export.
- Reiniciar API local en 4010 (migración aplicada) y admin dev 5199 / app web 8090.
- Playwright: ciudadano crea → califica tras REALIZADO (rating visible en admin), reabre (vuelve EN_PROCESO, historial muestra reabierta), comenta (mensaje visible en admin detalle); dashboard muestra analítica; CSV exporta; contadores de no leídas exactos.
