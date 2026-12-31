# v3 backend — reporte de implementación

Fecha: 2026-12-31
Rama: `rudolfdev`

## Alcance implementado

- **Prisma**: campos nuevos en `Complaint` (`rating`, `ratingComment`, `ratedAt`, `resolvedAt`, `reopenedCount`) y modelo `ComplaintMessage` con índice por `complaintId` y `@@map("complaint_messages")`. Migración `20261231135851_v3_quick_wins` creada y aplicada en `quejas` (dev) y `quejas_test` (deploy).
- **Endpoints** (`/api/v1`):
  - `GET /notifications/unread-count` (auth) → `{ data: { count } }`.
  - `POST /complaints/:id/reopen` (CIUDADANO dueño).
  - `GET /complaints/:id/history` (ADMIN, SUPPORT, SE asignado, CIUDADANO dueño).
  - `POST /complaints/:id/messages` (CIUDADANO dueño) y `GET /complaints/:id/messages` (mismos roles que historial).
  - `POST /complaints/:id/rating` (CIUDADANO dueño).
  - `GET /complaints/export` (ADMIN, SUPPORT) con `@Res()`, BOM UTF-8, `text/csv; charset=utf-8`, `Content-Disposition` con `quejas-YYYYMMDD-HHmm.csv`, encabezados del contrato, filtros equivalentes a `GET /complaints`, máximo 5000 filas y escape de comillas/saltos.
  - `GET /complaints/analytics` (ADMIN, SUPPORT) con `porEstado`, `porTipo`, promedios redondeados a 2 decimales, totales, `porAgente` (solo SE con asignadas > 0) y serie de últimos 14 días.
- **Reglas de estado**: `changeStatus` setea `resolvedAt` al pasar a `REALIZADO` y lo limpia al salir de `REALIZADO` (ADMIN). Reapertura pasa a `EN_PROCESO`, limpia `resolvedAt`, incrementa `reopenedCount`, audita, emite `complaint.updated` y notifica al asignado.
- **Realtime**: nuevo evento `complaint.message.created` con payload `{ complaintId, message }` (el sobre agrega `event` y `at`) emitido a staff, dueño y asignado.
- **Auditoría**: `complaint.reopen`, `complaint.message`, `complaint.rating` además de los existentes.
- **Notificaciones**: mensajes `El ciudadano reabrió la queja.` y `Nuevo mensaje del ciudadano en la queja.` al asignado.
- **Tipos/selects**: `ComplaintListItem` y `ComplaintDetail` incluyen `rating`, `ratingComment`, `ratedAt`, `resolvedAt`, `reopenedCount`.

## Pruebas

- `npx tsc --noEmit -p tsconfig.json`: OK.
- `npx eslint "src/**/*.ts" "test/**/*.ts" --max-warnings=0`: OK.
- `npx jest --silent`: 28 suites, **181 pruebas** en verde (161 previas + 20 nuevas en `complaints.service.v3.spec.ts` y `notifications.service.spec.ts`).
- `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json`: 9 suites, **48 pruebas** en verde (42 previas + 6 nuevas en `test/v3.e2e-spec.ts`).

## Notas / decisiones

- `GET /complaints/export`: la columna `asignada` se llena con el nombre completo del agente asignado (no existe `assignedAt` en el modelo); `cerrada` usa `resolvedAt` ISO o vacío. `calificacion` vacío si no hay rating.
- `analytics` usa días UTC para `serieUltimos14Dias` y redondea promedios a 2 decimales; `reabiertas` cuenta quejas no borradas con `reopenedCount > 0`.
- Las pruebas e2e de v3 usan un ciudadano dedicado (`v3.ciudadano@quejas.local`) para aislar el contador de no leídas y limpiar datos con prefijo `e2e.v3.`.
- `POST` nuevos responden 201 (comportamiento por defecto de Nest, igual que `/complaints/:id/responses`).
