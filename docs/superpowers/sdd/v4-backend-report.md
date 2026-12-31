# v4 backend report

Branch: `rudolfdev` (backend-quejas). Implementation committed as `feat(api): prioridad/SLA, bulk, plantillas, auditoría, ajustes, notificaciones a soporte y exports`.

## Modelo y migración Prisma

- Migración `20261231143446_v4_admin` aplicada en `quejas` (`migrate dev`) y `quejas_test` (`migrate deploy`).
- `enum Priority { BAJA MEDIA ALTA }` (orden de declaración para ordenar BAJA < MEDIA < ALTA).
- `Complaint`: `priority` (default `MEDIA`), `dueAt`, `duplicateOfId` con relación auto `ComplaintDuplicate` (`onDelete: SetNull`), índices `priority` y `dueAt`.
- `User`: `lastLoginAt` y relación `responseTemplates` (`TemplateAuthor`).
- `ResponseTemplate`: `title`, `body`, `active`, `createdById` nullable (`SetNull`), timestamps; tabla `response_templates`.
- `Setting`: `key` PK, `value`, `updatedAt`; tabla `settings`.

## Reglas SLA y prioridad

- `complaints.constants.ts`: `SLA_HOURS = { ALTA: 24, MEDIA: 72, BAJA: 168 }`, `computeDueAt(priority, from = now)`, `isOverdue(dueAt, status, deletedAt, now)`.
- Vencida: `dueAt < now && status != REALIZADO && deletedAt == null`.
- Al crear una queja se guarda `priority = MEDIA` y `dueAt = now + 72h`. Al cambiar `priority` vía `PATCH /complaints/:id` se recalcula `dueAt` desde `now` solo si la prioridad cambia.
- `lastLoginAt` se actualiza en login exitoso (todos los clientes) y se expone en `UserPublic` (`USER_PUBLIC_SELECT`).

## Endpoints backend implementados

- `PATCH /complaints/:id` (ADMIN): `{ description?, typeId?, priority? }`, al menos uno (400), valida tipo activo, recalcula `dueAt`, audita `complaint.edit`, emite `complaint.updated`, devuelve detalle con `duplicateOf`.
- `POST /complaints/:id/duplicate` (ADMIN): `{ duplicateOfId }`; valida actual/original no borradas y distinto id; rechaza ya duplicada con 409; setea `duplicateOfId`, `status = REALIZADO`, `resolvedAt`; audita `complaint.duplicate`; notifica al ciudadano `Tu queja se marcó como duplicada de otra.`; emite `complaint.updated`; devuelve detalle.
- `POST /complaints/bulk-assign` (SUPPORT, ADMIN): `{ ids[1..100], assignedToId }`; valida SE activo; asigna no borradas/no `REALIZADO` (omite ya asignadas al mismo agente); notifica, audita `complaint.assign` y emite `complaint.updated` por cada actualizada; `{ updated, skipped }`.
- `POST /complaints/bulk-unassign` (SUPPORT, ADMIN): desasigna no borradas, asignadas y no `REALIZADO`; notifica al agente previo, audita `complaint.unassign`, emite; `{ updated, skipped }`.
- `POST /complaints/bulk-delete` (ADMIN): soft delete de existentes no borradas; audita `complaint.delete` y emite; `{ updated, skipped }`.
- `GET /complaints`: filtros nuevos `priority`, `unassigned`, `overdue`, `createdById`; `sort` en allowlist `createdAt|updatedAt|priority|dueAt|status` con `order` y tiebreaker `id`; select/list item con `priority`, `dueAt`, `rating`, `duplicateOfId`.
- `GET /complaints/assigned` (SE): filtros `priority`, `overdue` y `sort/order`.
- `GET /complaints/:id`: agrega `priority`, `dueAt`, `duplicateOfId` y `duplicateOf: { id, description } | null`.
- `GET /complaints/analytics` (ADMIN, SUPPORT): `from?`, `to?` (filtro por `createdAt`; promedios de resolución/calificación también por `createdAt` en rango), `days?` (1..31, default 14 para la serie); agrega `porPrioridad`, `vencidas`, `sinAsignar { total, masAntiguas (max 5, createdAt asc) }`, `topCiudadanos` (max 5) y `vencidas` por agente.
- `GET /complaints/analytics/export` (ADMIN, SUPPORT): CSV `analitica-YYYYMMDD.csv` con BOM, secciones KPI `clave,valor`, `Por tipo`, `Por agente` y `Por prioridad`.
- `GET /complaints/export` (ADMIN, SUPPORT): mismas columnas previas + `prioridad,vencida` (`sí`/`no`), acepta filtros nuevos.
- `GET/POST/PATCH/DELETE /response-templates`: lectura ADMIN/SUPPORT/SE (activas; `includeInactive=true` solo ADMIN), mutaciones ADMIN; 201 al crear; borrado real 200 `{ message }`; validaciones título 2..80 y cuerpo 1..2000.
- `GET /audit` (ADMIN): paginado, filtros `actorId`, `action` exacta o prefijo con `*` final, `entityType`, `from`, `to`; orden `createdAt desc` con tiebreaker `id`; items con actor resuelto y `details` objeto/null.
- `GET /users/:id/complaints` (ADMIN, SUPPORT): quejas del ciudadano (`createdById`) paginadas con shape de list item; 404 si el usuario no existe.
- `POST /users/:id/revoke-sessions` (ADMIN): revoca refresh tokens; 200 `{ message: 'Sesiones cerradas' }`; permitido sobre uno mismo.
- `POST /users/:id/force-password-change` (ADMIN): `mustChangePassword = true` + revoca refresh tokens; 400 sobre uno mismo; 200.
- `GET /settings` (cualquier autenticado) y `PATCH /settings` (ADMIN): claves `org.name`/`org.supportEmail`, defaults `orgName = 'Línea de Quejas'`, `supportEmail = ''`; validación `orgName` 2..80, `supportEmail` email o `''`; audita `settings.update`.
- `GET /users/export` (ADMIN): CSV `usuarios-YYYYMMDD.csv` con BOM y encabezados `id,nombre,apellido,ci,email,rol,activo,eliminado,ultimo_acceso,creado`; filtros de `/users`.
- `GET /notifications`: `unread=true` filtra no leídas; `NotificationItem` mantiene/incluye `complaintId`.
- Al crear queja se notifica a todos los usuarios activos SUPPORT y ADMIN con `Nueva queja recibida: <tipo>.` (emite `notification.created` por cada uno vía `NotificationsService.create`).
- Email de reset: asunto con prefijo `[<orgName>] ` cuando existe `Setting org.name` no vacío (lectura directa en `SettingsService.getOrgName()`); sin prefijo si no existe o está vacío.
- Realtime: `complaint.updated` amplía payload opcional con `priority`, `dueAt` y `duplicateOfId`; sin eventos nuevos.

## Utilidades y exports

- `src/common/utils/csv.util.ts`: `csvCell`, `csvDocument` (BOM + escaping + colapso de saltos), `dateStamp`.
- Exports de quejas, analítica y usuarios comparten el mismo escape.

## Verificación ejecutada

- `npx tsc --noEmit -p tsconfig.json`: OK.
- `npx eslint "src/**/*.ts" "test/**/*.ts" --max-warnings=0`: OK.
- `npx jest --silent`: 35 suites, 232 tests verdes (base previa 181 + 51 nuevos).
- `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json --runInBand`: 10 suites, 59 tests verdes (base previa 48 + 11 nuevos en `test/v4.e2e-spec.ts`).
- Specs nuevos unitarios: `complaints.service.v4.spec.ts`, `settings.service.spec.ts`, `response-templates.service.spec.ts`, `audit.service.list.spec.ts`, `users.service.v4.spec.ts`, `email.service.spec.ts`, `auth.service.v4.spec.ts`; ampliado `notifications.service.spec.ts`.

## Notas / decisiones

- `GET /complaints/analytics` con rango filtra por `createdAt` todos los agregados (incluidos promedios y por agente); la serie diaria usa `days` (default 14) respecto de hoy, independiente de `from`/`to`.
- `bulk-assign` omite quejas ya asignadas al mismo agente destino además de las `REALIZADO`/borradas/inexistentes.
- La respuesta CSV de usuarios usa `sí`/`no` para `activo`/`eliminado`.
- Se agregaron audits `user.revoke_sessions` y `user.force_password_change` además de los exigidos por el contrato.
