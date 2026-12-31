# Backend Task 5 Report

**Task:** Módulo Audit + Users
**Status:** COMPLETED
**Commit:** `8c71c9441196bdbf7e6c4560d66c839ef2342836` — `feat(users): add admin user management, restore, SE workload and soft delete with audit`
**Branch:** `main`

## Files Created

- `backend/src/modules/audit/audit.module.ts`
- `backend/src/modules/audit/audit.service.ts`
- `backend/src/modules/audit/audit.service.spec.ts`
- `backend/src/modules/users/users.module.ts`
- `backend/src/modules/users/users.controller.ts`
- `backend/src/modules/users/users.service.ts`
- `backend/src/modules/users/users.dto.ts`
- `backend/src/modules/users/user.select.ts`
- `backend/src/modules/users/users.service.spec.ts`
- `backend/test/users.e2e-spec.ts`

## Files Modified

- `backend/test/test-app.ts`: added `AuditModule` and `UsersModule` to the test application imports so the Task 5 e2e suite can load the new modules before Task 9 wires them into `AppModule`.

## Implementation Notes

### Audit module

- `AuditModule` is `@Global()` and exports `AuditService`.
- `AuditService.log(params)` writes `auditLog.create({ data: { actorId, action, entityType, entityId, details } })` with nullable fields normalized to `null`.
- Persistence errors are caught, logged with `Logger.error`, and swallowed so audit failures never break domain operations.

### Users module

- `USER_PUBLIC_SELECT` in `user.select.ts` selects only the public columns (`id`, `name`, `lastname`, `ci`, `email`, `role`, `isActive`, `mustChangePassword`, `lockedUntil`, `deletedAt`, `createdAt`, `updatedAt`) and never `passwordHash`.
- `ListUsersQueryDto` extends `PaginationDto` and adds `q`, `role`, `isActive` and `deleted`; boolean query params transform exact `'true'`/`'false'` strings and reject other values.
- `CreateUserDto` validates employee role (`ADMIN`/`SUPPORT`/`SE`), CI format, email and password policy. `UpdateUserDto` supports optional `name`, `lastname`, `email`, `role` and `isActive`.
- `findAll` filters `q` across `name`, `lastname`, `email` and `ci` using `escapeLike`, supports `role`/`isActive`, excludes soft-deleted users by default and returns only soft-deleted users with `deleted=true`, ordered by `createdAt desc, id desc`, with pagination metadata via `paginatedMeta`.
- `findOne` returns `404 Usuario no encontrado` when missing or soft-deleted.
- `create` normalizes email lowercase and CI trimmed, checks duplicates including soft-deleted accounts (pinned `409` disabled message), hashes passwords with bcrypt 12 rounds, forces `mustChangePassword: true`, sets `isActive: true`, and records `user.create` in the audit log.
- `update` enforces self-protection rules (`403 No puedes cambiar tu propio rol`, `403 No puedes desactivar tu propia cuenta`), blocks disabling or changing the role of an `SE` with open complaints (`409 USER_HAS_OPEN_COMPLAINTS`, message `Este agente tiene quejas abiertas asignadas. Reasígnalas antes de continuar.`, `details: { count }`), checks email uniqueness on change, updates the record and records `user.update`.
- `remove` blocks self-deletion (`403 No puedes eliminar tu propia cuenta`), applies the SE open-complaints rule, performs soft delete plus deactivation and refresh-token revocation inside `$transaction`, and records `user.delete`.
- `restore` loads whether deleted or not (`404` if missing), clears `deletedAt`, reactivates, resets `failedLoginAttempts` and `lockedUntil`, and records `user.restore`.
- `getSeWorkload` lists active non-deleted `SE` users, groups non-deleted complaints by `assignedToId` and `status`, returns `PENDING`/`EN_PROCESO`/`REALIZADO` counts plus `total`, and sorts by `name asc`.
- `UsersController` exposes `GET /users`, `GET /users/se/workload` (declared before `:id`), `GET /users/:id`, `POST /users`, `PATCH /users/:id`, `DELETE /users/:id` (returns `{ message: 'Usuario eliminado correctamente' }`) and `POST /users/:id/restore`, guarded with JWT, roles and password-change guards.

## Deviations / Notes

- `UsersController` includes `PasswordChangeGuard` (`@UseGuards(JwtAuthGuard, RolesGuard, PasswordChangeGuard)`) so employees created with `mustChangePassword=true` receive the pinned `403 PASSWORD_CHANGE_REQUIRED` envelope immediately in e2e, matching the existing `AuthController` pattern before Task 9 installs the global guard chain.
- `test-app.ts` was updated to import `AuditModule` and `UsersModule`; it remains a temporary test bootstrap until Task 9 replaces it with `configureApp`.
- `create` and `update` also write audit entries (`user.create`, `user.update`) in addition to the explicitly required `user.delete` and `user.restore`.

## Verification Evidence

Failing tests first:

```text
cd backend
npx jest src/modules/users -t "desactivar SE con quejas abiertas"
→ Test Suites: 1 failed, 1 total
→ Cannot find module './users.service' from 'src/modules/users/users.service.spec.ts'
```

Unit tests:

```text
cd backend
npx jest src/modules/users src/modules/audit --runInBand
→ Test Suites: 2 passed, 2 total
→ Tests: 17 passed, 17 total

npx jest --silent --runInBand
→ Test Suites: 18 passed, 18 total
→ Tests: 76 passed, 76 total
```

E2E tests (MySQL `quejas_test`, migrations and seed applied):

```text
cd backend
npx prisma migrate deploy
→ No pending migrations to apply.

npx tsx prisma/seed.ts
→ Seed completado: tipos de queja y cuentas demo listos

DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/users.e2e-spec.ts --runInBand
→ Test Suites: 1 passed, 1 total
→ Tests: 6 passed, 6 total
```

E2E test names:

- `ADMIN lista usuarios paginados sin passwordHash`
- `ADMIN crea empleado y el empleado debe cambiar contraseña antes de usar la API (403 PASSWORD_CHANGE_REQUIRED)`
- `SUPPORT no puede acceder a /users (403)`
- `no permite rol desconocido ni password débil (400 con fields)`
- `DELETE /users/:id y POST /users/:id/restore funcionan para ADMIN`
- `admin no puede cambiarse el rol a sí mismo (403)`

Static checks:

```text
cd backend
npm run lint
→ eslint "{src,scripts,test}/**/*.ts" --max-warnings=0: passed, no warnings.

npm run typecheck
→ tsc --noEmit -p tsconfig.json: passed, no diagnostics.

npm run build
→ nest build: passed.
```

## Concerns

- No functional concerns. The pre-existing modified/untracked docs in `docs/superpowers/sdd/` belong to other tasks and were not included in the Task 5 commit. This report file is untracked and not part of the commit.
