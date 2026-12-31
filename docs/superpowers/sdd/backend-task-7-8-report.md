# Backend Tasks 7–8 Report — Notifications module and complaints workflow

**Status:** COMPLETE
**Commits:**
- `e689816` — `feat(notifications): add notification creation, own list and read endpoints`
- `256f29f` — `feat(complaints): add assignment, status transitions, responses, notifications and audit trail`
**Date:** 2026-12-30

## Task 7 — NotificationsModule

### Scope implemented

- Created `backend/src/modules/notifications/notifications.service.ts`:
  - Exports `NotificationItem` and `CreateNotificationInput`.
  - `create(input)` inserts `userId`, `complaintId` (null when omitted) and `message` with no audit row.
  - `listMine(userId, query)` filters by `userId`, selects only `id`, `message`, `read`, `complaintId`, `createdAt`, orders `createdAt desc`, paginates with `paginatedMeta`.
  - `markRead(userId, id)` loads by `{ id, userId }`, returns 404 `Notificación no encontrada` when absent or owned by another user, updates `read: true`, returns `NotificationItem`.
  - `markAllRead(userId)` updates `where: { userId, read: false }` and returns `{ updated: count }`.
- Created `notifications.controller.ts` under `@Controller('notifications')` with `JwtAuthGuard`, `RolesGuard`, `PasswordChangeGuard`:
  - `GET /notifications` → `listMine(user.id, query: PaginationDto)`.
  - `PATCH /notifications/read-all` declared before `PATCH /notifications/:id/read` → `markAllRead(user.id)`.
  - `PATCH /notifications/:id/read` → `markRead(user.id, id)`.
- Created `notifications.module.ts`, exporting `NotificationsService`.
- Updated `backend/test/test-app.ts` to import `NotificationsModule` so notification routes are mounted in e2e tests.

### Tests written (TDD)

Unit `notifications.service.spec.ts`:
- `create guarda message, userId y complaintId`.
- `listMine filtra por userId y ordena createdAt desc paginado`.
- `markRead de notificación ajena o inexistente responde 404 Notificación no encontrada`.
- `markRead marca read=true y devuelve solo id, message, read, complaintId, createdAt`.
- `markAllRead actualiza solo las no leídas del usuario`.

E2E `backend/test/notifications.e2e-spec.ts`:
- `GET /notifications devuelve solo las mías con meta`.
- `PATCH /notifications/:id/read de otro usuario devuelve 404`.
- `PATCH /notifications/read-all devuelve updated`.

### TDD evidence

- Red: `npx jest src/modules/notifications -t "create guarda message"` → FAIL, `Cannot find module './notifications.service'`.
- Green: `npx jest src/modules/notifications` → 1 suite, 5 tests passed.
- E2E: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/notifications.e2e-spec.ts` → 1 suite, 3 tests passed.

## Task 8 — Complaints workflow

### Scope implemented

- Extended `complaints.dto.ts` with `AssignComplaintDto` (`@IsUUID`), `UpdateComplaintStatusDto` (`@IsEnum(ComplaintStatus)`) and `CreateResponseDto` (`@IsString @MinLength(1) @MaxLength(2000)`).
- Added `ALLOWED_SE_TRANSITIONS` to `complaints.types.ts`.
- Created `notification-messages.ts` with `STATUS_LABELS` and `NOTIFICATION_MESSAGES` (`assignedToSe`, `unassignedFromSe`, `responseAdded`, `statusChanged`).
- Created `complaints-responses.service.ts` (`ComplaintsResponsesService.create` inserting a response row and returning `ComplaintResponseItem`).
- Extended `ComplaintsService` with injected `NotificationsService`, `AuditService` and `ComplaintsResponsesService`:
  - `loadComplaint` / `loadComplaintForActor`: 404 `Queja no encontrada` for missing or soft-deleted complaints; `SE` scoping returns 404 when not assigned to the actor.
  - `assign`: validates active non-deleted `SE` target (400 `VALIDATION_ERROR` `El usuario asignado debe ser un agente SE activo`); rejects `REALIZADO` (409 `No se puede reasignar una queja finalizada`); rejects same assignee (409 `La queja ya está asignada a ese agente`); updates `assignedToId`, notifies assignee (`assignedToSe`), audits `complaint.assign` with `{ assignedToId }`, returns `findOne`.
  - `unassign`: rejects unassigned (409 `La queja no está asignada`) and `REALIZADO` (409 `Solo se puede desasignar una queja pendiente o en proceso`); clears `assignedToId`, notifies previous `SE` (`unassignedFromSe`), audits `complaint.unassign`, returns detail.
  - `changeStatus`: rejects same status (409 `La queja ya se encuentra en ese estado`); enforces `ALLOWED_SE_TRANSITIONS` for `SE` (403 `FORBIDDEN` `No puedes realizar esa transición de estado`); `ADMIN` bypasses transition table; notifies creator with `statusChanged(status)`, audits `complaint.status` details `{ from, to }`, returns detail.
  - `addResponse`: loads for actor, creates response via `ComplaintsResponsesService`, moves `PENDIENTE` to `EN_PROCESO`, notifies creator (`responseAdded`), audits `complaint.response` details `{ responseId }`, returns detail.
  - `remove`: soft-deletes with `deletedAt` and audits `complaint.delete`.
- Added controller routes on `ComplaintsController`:
  - `PATCH /complaints/:id/assign` (`SUPPORT`, `ADMIN`).
  - `PATCH /complaints/:id/unassign` (`SUPPORT`, `ADMIN`).
  - `PATCH /complaints/:id/status` (`SE`, `ADMIN`).
  - `POST /complaints/:id/responses` (`SE`, `ADMIN`, 201).
  - `DELETE /complaints/:id` (`ADMIN`).
- Updated `ComplaintsModule` to import `NotificationsModule` and provide `ComplaintsResponsesService`.
- Updated existing `complaints.service.spec.ts` constructor call to pass the new mocked dependencies.

### Tests written (TDD)

Unit `complaints.service.workflow.spec.ts` (21 tests) covering all transitions, assignment/unassignment validation and side effects, responses, notifications, audit entries and soft delete pinning the exact messages from the plan.

E2E `backend/test/complaints-workflow.e2e-spec.ts`:
- `it('flujo completo: ciudadano crea, soporte asigna, SE responde, SE cambia a REALIZADO, ciudadano ve respuesta y notificación')`.
- `it('SE no puede asignar ni cambiar estado de queja ajena (403/404)')`.
- `it('SUPPORT puede asignar y desasignar; ADMIN puede eliminar la queja (soft)')`.
- `it('ADMIN no puede asignar a un CIUDADANO (400)')`.

### TDD evidence

- Red: `npx jest src/modules/complaints -t "SE asignado puede PENDIENTE"` → FAIL, `Cannot find module './complaints-responses.service'`.
- Green: `npx jest src/modules/complaints` → 4 suites, 44 tests passed.
- E2E: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/complaints-workflow.e2e-spec.ts` → 1 suite, 4 tests passed.

## Verification commands (final state)

- `cd backend && npm run typecheck` → PASS (no output).
- `cd backend && npm run lint` → PASS (0 problems).
- `cd backend && npx jest src/modules/notifications` → 1 suite, 5 tests passed.
- `cd backend && npx jest src/modules/complaints` → 4 suites, 44 tests passed.
- `cd backend && npx jest` → 23 suites, 125 tests passed.
- Notifications e2e → 1 suite, 3 tests passed.
- Complaints workflow e2e → 1 suite, 4 tests passed.
- Full e2e with auth throttle overrides set to `1000` against `quejas_test` → 5 suites, 27 tests passed.

## Concerns / notes

- `PATCH /notifications/:id/read` controller wraps the service result as `{ data: notification }` because `TransformInterceptor` destructures a top-level `message` property as envelope text; without the wrapper `NotificationItem.message` would be dropped from the JSON response. The service contract still returns `NotificationItem`.
- `backend/test/test-app.ts` was updated in Task 7 to mount `NotificationsModule`; this file was not listed in the Task 7 file list but is required for its e2e spec.
- Existing `complaints.service.spec.ts` required a one-line constructor update because `ComplaintsService` now takes `NotificationsService`, `AuditService` and `ComplaintsResponsesService`; file was not listed in the Task 8 modify list.
- `DELETE /complaints/:id` returns the default success envelope with no data; deleting an already soft-deleted complaint returns 404 `Queja no encontrada`, per `loadComplaint`.
- Unit coverage for `ComplaintsResponsesService.create` is indirect through the workflow spec and e2e; no separate spec file was requested by the plan.
