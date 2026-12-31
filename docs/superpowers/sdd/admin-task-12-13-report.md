# Tasks 12–13 report — ComplaintDetailPage and UsersPage

**Status:** COMPLETE (with one Playwright subcheck pending Task 15 dependency; see Concerns)
**Branch:** `main`

## Commits

- `8a9885c` — `feat(admin): complaint detail with status flow, assignment, responses and OSM link` (Task 12)
- `3598794` — `feat(admin): users management with employee creation and open-complaints guard` (Task 13)

## Task 12 — ComplaintDetailPage

### Files created / modified

- Created: `admin/src/pages/complaints/ComplaintDetailPage.tsx`
- Created: `admin/test/status-flow.test.mjs`
- Modified: `admin/src/App.tsx` (real lazy `ComplaintDetailPage` replaces stub on `/complaints/:id`)
- Modified: `admin/src/api/complaints.ts` (`addComplaintResponse` accepts optional `{ silentError }` for inline form errors)

### Implementation notes

- Query `['complaints', 'detail', id]` with `refetchInterval: 20_000`, `enabled: Boolean(id)`.
- Back link goes to `/my-complaints` for SE and `/complaints` for ADMIN/SUPPORT; `PageHeader` title is
  `Detalle de la queja`.
- Header card shows status Badge, type Badge, `Ciudadano:`, `Asignado a:` (`Sin asignar` fallback),
  `Creada:` and `Actualizada:` with `formatDateTime`.
- Description card shows full description. Location row shows `${lat.toFixed(6)}, ${lon.toFixed(6)}` and
  external link `https://www.openstreetmap.org/?mlat=<lat>&mlon=<lon>#map=17/<lat>/<lon>` with
  `target="_blank" rel="noopener noreferrer"` and label `Ver en OpenStreetMap`; missing coordinates show
  `Sin ubicación registrada.`.
- Status section:
  - ADMIN gets `Select` labeled `Cambiar estado a…` with `allowedStatusTransitions(status, 'ADMIN', false)`;
    selecting a target calls `updateComplaintStatus(id, next, { silentError: true })`.
  - SE assigned gets per-transition buttons: `Iniciar atención` (PENDIENTE → EN_PROCESO) and
    `Marcar como realizado` (EN_PROCESO → REALIZADO). Section hidden when transitions are empty.
  - Success: toast `Estado actualizado` + invalidate `['complaints']`. Failures render inline with
    `getErrorMessage`.
- Assignment section (ADMIN/SUPPORT): `Asignar`/`Reasignar` opens existing `AssignModal`; when assigned and
  `canUnassign(status)`, `Desasignar` opens `ConfirmModal` with the same Task 11 copy (`Desasignar queja`,
  `La queja quedará sin asignar y el agente recibirá un aviso.`).
- Responses list renders in API order (ascending) with `fullName`, `formatDateTime` and response text; empty
  text `Aún no hay respuestas para esta queja.`.
- Response form shown when `canRespond(status, role, isAssignedSe)`: `Textarea` label `Respuesta`,
  `maxLength={2000}`, counter `N/2000`, hint `Al responder, la queja pasa a En proceso.`, zod 1..2000,
  submit button `Enviar respuesta` with loading; success toast `Respuesta enviada`, clears field, invalidates
  detail; field/general errors inline with `getFieldErrors`/`getErrorMessage` (`silentError: true`).
- 403/404 renders `ErrorState` `No encontramos esa queja` / `Puede que ya no esté disponible o que no tengas
  acceso.` with button `Volver a la bandeja`; other failures render retry `ErrorState`.

### TDD and verification (Task 12)

1. Created `admin/test/status-flow.test.mjs` first; initial run failed on missing
   `ComplaintDetailPage.tsx` (and the existing `canRespond` assertions already passed).
2. `cd admin && npm test` — 80 tests, 80 pass, 0 fail.
3. `cd admin && npx tsc -b --noEmit` — exit 0.
4. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`).
5. `cd admin && npm run build` — exit 0.
6. Playwright checks (isolated contexts against backend 4010 and Vite dev server 5200):
   - Admin opened the seeded PENDIENTE complaint, verified description, `Aún no hay respuestas para esta
     queja.`, response form, `Asignado a: Sin asignar`; assigned it to `Agente SE` from the detail page
     (`Asignado a: Agente SE`).
   - Sent response `Respuesta de prueba Task 12`: counter showed `27/2000`, response appeared in the list,
     status Badge changed from `Pendiente` to `En proceso`, toast `Respuesta enviada` visible.
   - OpenStreetMap link `href` was
     `https://www.openstreetmap.org/?mlat=-16.5&mlon=-68.13#map=17/-16.5/-68.13`.
   - SE on own assigned complaint saw `Marcar como realizado` and the response form, link `Volver` pointed to
     `/my-complaints`, no select (not ADMIN).
   - SE opening a foreign/unassigned complaint saw `No encontramos esa queja`, the access message and
     `Volver a la bandeja`.
   - Admin selected `Realizado` in the select: toast `Estado actualizado`, Badge changed to `Realizado`.
   - `browser_resize` 360×800 on detail: `document.documentElement.scrollWidth === 360 === innerWidth`, no
     horizontal overflow.
7. `impeccable detect` on Task 12–13 UI files: exit 0 (4 files scanned, regex matching only).

## Task 13 — UsersPage

### Files created / modified

- Created: `admin/src/pages/users/UsersPage.tsx`
- Created: `admin/src/components/users/UserFormModal.tsx`
- Created: `admin/src/components/users/UserEditModal.tsx`
- Created: `admin/src/lib/users.ts`
- Created: `admin/test/users-params.test.mjs`
- Modified: `admin/src/api/users.ts` (full user CRUD + restore added; `getSeWorkload` kept)
- Modified: `admin/src/App.tsx` (real lazy `UsersPage` replaces stub on `/users`)
- Modified: `admin/src/components/shared/RowActionsMenu.tsx` (optional `hint` on `RowAction`, rendered inside the
  disabled menuitem and as `title`)

### Implementation notes

- `lib/users.ts` exports pure `userListParams(params)` plus `UserStatusFilter`/`UserFilterParams`. It omits
  empty values, trims `q`, keeps numeric/boolean values, maps `status` `'' → no filter`,
  `'active' → isActive: true`, `'inactive' → isActive: false`, `'deleted' → deleted: true`. The mapping lives
  only in `userListParams`.
- `api/users.ts` exports:
  - `listUsers(params)` → `GET /users` using `userListParams`, returns `{ data, meta }` with pagination fallback.
  - `getUser(id)` → `GET /users/:id`.
  - `createUser(input, { silentError? })` → `POST /users`.
  - `updateUser(id, input, { silentError? })` → `PATCH /users/:id`.
  - `deleteUser(id, { silentError? })` → `DELETE /users/:id`.
  - `restoreUser(id)` → `POST /users/:id/restore`.
  - `getSeWorkload()` → `GET /users/se/workload` (unchanged).
- `UsersPage`:
  - Filters: search debounced 250 ms (`Buscar usuarios`, placeholder `Nombre, CI o correo`), role select
    (`Todos`, Administrador, Soporte, Agente SE, Ciudadano), state select (`Todos`, `Activos`, `Inactivos`,
    `Eliminados`). Any filter change resets `page` to 1; page-overrun guard moves to last valid page.
  - Query `['users', 'list', filters]`, no `refetchInterval`, `placeholderData: keepPreviousData`.
  - Desktop table: Nombre (`fullName`), CI, Correo, Rol Badge, Estado Badge (Activo `success`, Inactivo
    `neutral`, Eliminado `danger`; text + color), Creado (`formatDate`), actions. Mobile cards include the same
    data + `RowActionsMenu`. `Pagination` with 20/page and summary
    `Mostrando X–Y de Z usuarios`.
  - Row actions: `Editar`; `Desactivar` (via confirmation modal) or `Activar`; `Ver quejas asignadas` for SE
    → `/complaints?assignedToId=<id>`; `Eliminar` (`danger`); for deleted users `Restaurar` (and
    `Ver quejas asignadas` if SE). Self row: `Desactivar` and `Eliminar` are disabled with visible hint
    `No puedes cambiar tu propio rol ni desactivar tu cuenta.`; the edit modal also disables the role select
    with the same hint.
  - `PageHeader actions`: `Nuevo empleado` opens `UserFormModal`.
  - `UserFormModal`: fields `Nombre`, `Apellido`, `CI` (`inputMode="numeric"`, digits 5..10, error
    `La CI debe tener entre 5 y 10 dígitos`), `Correo`, `Rol` (`EMPLOYEE_ROLE_OPTIONS`), `Contraseña inicial`
    (`PasswordInput`) with `Generar` (`generateInitialPassword()`) and `Copiar`
    (`navigator.clipboard.writeText` → toast `Contraseña copiada`), checklist `getPasswordChecks` (icon + text)
    and notice `La persona deberá cambiar esta contraseña al iniciar sesión.`. Zod validation includes policy.
    `createUser` uses `silentError: true`; server field errors via `getFieldErrors`, general via
    `getErrorMessage`. Success → toast `Empleado creado`, invalidates `['users']`, closes and refetches.
  - `UserEditModal`: edits nombre, apellido, correo, rol via `updateUser(..., { silentError: true })`; success
    toast `Usuario actualizado`, invalidates `['users']` (and `['complaints']` when role changed). 409
    `USER_HAS_OPEN_COMPLAINTS` renders inline `role="alert"` banner with
    `No se puede completar: este agente tiene ${count} queja(s) abierta(s). Reasígnalas antes de continuar.`
    and underlined link `Ver quejas del agente` → `/complaints?assignedToId=<id>`; modal stays open, no toast.
  - Delete/deactivate confirmations use `ConfirmModal` with the same 409 banner handling and `silentError: true`
    (no generic toast for this case). Delete copy: `Eliminar usuario` / `La cuenta se marcará como eliminada y
    no podrá iniciar sesión. Podrás restaurarla después.` → toast `Usuario eliminado`. Restore: `Restaurar
    cuenta` / `La cuenta volverá a estar activa y podrá iniciar sesión con su contraseña actual.` (tone
    `primary`) → toast `Cuenta restaurada`. Deactivate/activate toasts: `Usuario desactivado` /
    `Usuario activado`. Every mutation invalidates `['users']`.
- Note on source contract: `generateInitialPassword` is imported by `UsersPage.tsx` and passed as
  `generatePassword` prop to `UserFormModal`; `'Empleado creado'` toast lives in the `UsersPage` `onCreated`
  callback. This satisfies the Task 13 source test while keeping modal logic reusable.

### TDD and verification (Task 13)

1. Created `admin/test/users-params.test.mjs` first; initial run failed with missing `src/lib/users.ts`.
2. `cd admin && npm test` — 83 tests, 83 pass, 0 fail.
3. `cd admin && npx tsc -b --noEmit` — exit 0.
4. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`; switched password watch to `useWatch` to
   avoid the `react(incompatible-library)` warning).
5. `cd admin && npm run build` — exit 0.
6. Playwright checks (isolated contexts, admin against backend 4010 and Vite dev server 5200):
   - `Nuevo empleado` → filled `Empleado / Prueba`, CI `88776655`, email
     `empleado.task13@quejas.local`, role `Agente SE`, clicked `Generar` (policy checklist all `cumple`,
     generated password captured in the password field only), created → toast `Empleado creado`, modal closed,
     row appeared with `Agente SE` and `Activo`.
   - Edited that row: changed name to `Empleado Editado` and role to `Soporte` → toast `Usuario actualizado`,
     updated row visible.
   - Deactivated then activated that employee → toasts `Usuario desactivado` / `Usuario activado`, badge
     toggled `Inactivo` → `Activo`.
   - Deleted that employee → toast `Usuario eliminado`; filtered `Eliminados` → row with Badge `Eliminado`;
     row actions menu showed only `Restaurar`; restored → toast `Cuenta restaurada`, row disappeared from the
     deleted filter and reappeared as `Activo` under `Todos`.
   - Logged in with the new account → landed on `/profile` with sidebar restricted to `Mi perfil` (see
     Concerns for forced-modal check).
   - As admin, `Desactivar` on `se@quejas.local` (open complaint count 1) → confirm modal stayed open with
     `role="alert"`:
     `No se puede completar: este agente tiene 1 queja(s) abierta(s). Reasígnalas antes de continuar.` plus
     `Ver quejas del agente` link to `/complaints?assignedToId=b55d6dbe-db35-4016-b673-adb549836c3d`; no
     generic toast. Clicking the link navigated to `/complaints?assignedToId=b55d6dbe-...` and the
     `Asignado a` select was preloaded with that agent id, list filtered to the agent's complaints.
   - Changing the same SE's role to `Soporte` in `UserEditModal` → same 409 banner inline, modal stayed open.
   - Own row (`admin@quejas.local`) actions: `Editar` enabled; `Desactivar` and `Eliminar` disabled with
     visible hint `No puedes cambiar tu propio rol ni desactivar tu cuenta.`; edit modal role select disabled
     with the same hint.
   - `browser_resize` 360×800 on `/users`: `document.documentElement.scrollWidth === 360 === innerWidth`;
     desktop table hidden, mobile card visible; `Nuevo empleado` modal at 360 also had no horizontal overflow.
7. Database cleanup after checks: temporary complaint hard-deleted, response removed, seeded complaint restored
   to `PENDIENTE` / unassigned / original `updatedAt`, token employee removed; task-created test employee
   cleaned up (`users` back to seeded + pre-existing walkthrough account).

## Concerns

- **Task 13 forced-password modal check depends on Task 15.** `/profile` still mounts the Task 15 placeholder
  stub (`ProfilePage` in `App.tsx` returns `null`), so logging in with the new employee lands on `/profile`
  and the sidebar gate works, but there is no `ChangePasswordModal`/dialog to press Escape on yet. The
  forced-modal behavior (`ChangePasswordModal` with `dismissible={false}` and `Escape` ignored) is already
  implemented and tested by Task 9 in isolation; the end-to-end check in the Task 13 Playwright list should
  be re-run once Task 15 replaces the `/profile` stub. This work did not touch `ProfilePage` to keep Task 15
  ownership intact.
- `addComplaintResponse` gained an optional `{ silentError?: boolean }` parameter and `restoreUser`/other
  user API helpers gained optional options only where Task 13 required `silentError: true`.
- Deactivation confirmation copy/tone were not fixed by the plan (`ConfirmModal` not explicitly specified for
  deactivate); implemented as `Desactivar usuario` with reversible-account copy and `tone="primary"` so the
  409 banner can render inline without changing the documented Delete/Restore copy.
- Port 5173 remains occupied by an unrelated process; verification used Vite dev server on port 5200 with the
  existing `/api` proxy to `http://localhost:4010`. Both processes started for verification were stopped.
