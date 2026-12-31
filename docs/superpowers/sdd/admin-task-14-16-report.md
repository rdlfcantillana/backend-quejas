# Tasks 14–16 report — ComplaintTypesPage, ProfilePage and NotFound/PWA decision

**Status:** COMPLETE
**Branch:** `main`

## Commits

- `7ae777e` — `feat(admin): complaint types management with 409 handling` (Task 14)
- `24c84e7` — `feat(admin): profile page, password change and logout` (Task 15)
- `1e4acde` — `feat(admin): not-found page and explicit no-PWA decision` (Task 16)

## Task 14 — ComplaintTypesPage

### Files created / modified

- Created: `admin/src/pages/complaint-types/ComplaintTypesPage.tsx`
- Created: `admin/src/components/complaints/ComplaintTypeFormModal.tsx`
- Created: `admin/test/types-contract.test.mjs`
- Modified: `admin/src/api/complaints.ts` (`createComplaintType`, `updateComplaintType` and
  `deleteComplaintType` accept optional `{ silentError?: boolean }`)
- Modified: `admin/src/App.tsx` (real lazy `ComplaintTypesPage` replaces the `/complaint-types` stub)
- Modified: `admin/src/pages/complaints/ComplaintsPage.tsx` (type filter query now calls
  `getComplaintTypes(false)` with key `['complaint-types', 'list', false]`, so inactive types disappear
  from `/complaints` as required by the plan)

### Implementation notes

- Query `['complaint-types', 'all']` calls `getComplaintTypes(true)`; no `refetchInterval`. Every mutation
  invalidates `['complaint-types']` and `['complaints']` (name/active changes affect the `/complaints` type
  select).
- Desktop table: Nombre, Estado (Badge `Activo` success / `Inactivo` neutral), Acciones. Mobile: stacked
  cards with the same `RowActionsMenu`; no page-level horizontal scroll at 360.
- `PageHeader` action `Nuevo tipo` opens `ComplaintTypeFormModal` with `Input` `Nombre`; zod rules
  `2..60` produce `El nombre debe tener al menos 2 caracteres` and `Máximo 60 caracteres`.
  Create → `createComplaintType(name, { silentError: true })` → toast `Tipo creado`.
- Actions: `Renombrar` (preloaded modal → `updateComplaintType(id, { name }, { silentError: true })` →
  toast `Tipo actualizado`), `Desactivar`/`Activar` (`updateComplaintType(id, { active })` → toast
  `Tipo desactivado`/`Tipo activado`), `Eliminar` (`danger`, `ConfirmModal` title
  `Eliminar tipo de queja`, message `El tipo dejará de estar disponible para nuevas quejas.`).
- 409 delete handling: `deleteComplaintType(id, { silentError: true })`; on error the `ConfirmModal`
  stays open and renders the API message (or fallback
  `Este tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.`) inside the modal
  `role="alert"` banner, plus an error toast with the same readable message.
- Server field errors map to `Nombre` via `getFieldErrors`; general error shown inline in the modal.

### Verification (Task 14)

- TDD: `test/types-contract.test.mjs` created first and failed with missing
  `src/pages/complaint-types/ComplaintTypesPage.tsx`; after implementation:
  - `npm test` — 85 tests, 85 pass, 0 fail.
  - `npx tsc -b --noEmit` — exit 0.
  - `npm run lint` — exit 0.
  - `npm run build` — exit 0.
- Playwright (backend 4010 + Vite dev server 5200, isolated admin context):
  - `/complaint-types` listed seeded types; `Nuevo tipo` modal created `Pruebas E2E` → row visible,
    toast `Tipo creado`.
  - `Renombrar` opened modal preloaded with `Pruebas E2E`; saved `Pruebas E2E Renombrado` → row updated,
    toast `Tipo actualizado`.
  - `Desactivar` → Badge `Inactivo`, toast `Tipo desactivado`; navigating to `/complaints` showed the
    `Tipo de queja` select without `Pruebas E2E Renombrado` (only active types).
  - `Eliminar` on `Agua` (type with complaints) → modal stayed open with inline banner
    `El tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.` and matching error toast.
  - `Eliminar` on `Pruebas E2E Renombrado` → row removed, toast `Tipo eliminado`.
  - `browser_resize` 360×800 on `/complaint-types`: `document.documentElement.scrollWidth === 360`;
    desktop table hidden, mobile card layout shown.
- `impeccable detect` on the new UI files: exit 0.

## Task 15 — ProfilePage, change password and logout

### Files created / modified

- Created: `admin/src/pages/profile/ProfilePage.tsx`
- Created: `admin/test/profile-contract.test.mjs`
- Modified: `admin/src/App.tsx` (real lazy `ProfilePage` replaces the `/profile` stub; stubs gone)
- `Header.tsx` and `Sidebar.tsx` needed no changes: Task 9 already wired Header's
  `Cambiar contraseña` menu item to `ChangePasswordModal` and `Cerrar sesión` to
  `try { await authApi.logout() } catch {} finally { logout() }`, and Task 8 already restricts the
  Sidebar to `Mi perfil` when `mustChangePassword` is true.

### Implementation notes

- `ProfilePage` uses `PageHeader title="Mi perfil"` and two `Card`s: `Datos personales` and
  `Cambiar contraseña`.
- Personal data form fields `Nombre`, `Apellido`, `Correo` start from `useAuthStore.user` and are
  refreshed by query `['auth', 'me']` → `authApi.getMe()` → `setUser`. Submit calls
  `authApi.updateMe({ name, lastname, email })`; success → `setUser(res)`, query cache updated, toast
  `Datos actualizados`; server field errors via `getFieldErrors` and general inline alert via
  `getErrorMessage` (updateMe already uses `silentError: true` in `api/auth.ts`).
- Password card button opens `<ChangePasswordModal open={...} forced={false} ... />` (Task 9 modal with
  current/new/confirm fields, policy checklist and match validation). Password values are never
  pre-filled, logged or persisted.
- Forced mode (`user.mustChangePassword`): renders only the password card plus
  `<ChangePasswordModal open forced onClose={() => {}} />`; on success Task 9 refreshes the token,
  clears the flag in the store and navigates to `homePathForRole(role)`.
- No `console.log` anywhere in `src/`.

### Verification (Task 15 + deferred Task 13 Playwright check)

- TDD: `test/profile-contract.test.mjs` created first and failed with missing
  `src/pages/profile/ProfilePage.tsx`; after implementation:
  - `npm test` — 88 tests, 88 pass, 0 fail.
  - `npx tsc -b --noEmit` — exit 0.
  - `npm run lint` — exit 0.
  - `npm run build` — exit 0.
- Playwright with `soporte@quejas.local` (isolated context):
  - `/profile` rendered both cards with `Nombre=Soporte`, `Apellido=Quejas`, `Correo=soporte@quejas.local`.
  - Changed name to `Soporte Editado` → toast `Datos actualizados`, Header displayed
    `Soporte Editado Quejas`, localStorage `ql-auth` held only the user profile (no token). Restored seeded
    name `Soporte` through the UI.
  - `Cambiar contraseña` modal with wrong current password → inline `role="alert"`
    `La contraseña actual no es correcta.`; modal stayed open and was cancelled.
  - `Cerrar sesión` → `/login`; `ql-auth` user became `null`; navigating to `/dashboard` and reloading
    stayed on `/login`.
- Deferred Task 13 forced-modal check (created temp employee `empleado.task15@quejas.local`, role `SE`,
  via `/users` as admin, capturing the generated password):
  - Login landed on `/profile`; forced modal `Cambia tu contraseña` was open with no close button, and
    Sidebar showed only `Mi perfil`; personal-data card was not rendered.
  - Pressing `Escape` twice left the modal open on `/profile`.
  - Navigating to `/dashboard` and `/complaint-types` redirected back to `/profile` with the modal open.
  - Submitting current generated password + new `NuevaClave123!` + confirmation → toast
    `Contraseña actualizada correctamente`, modal closed, redirected to `/my-complaints` (SE home), full
    Sidebar restored.
  - `Cerrar sesión` → `/login`; reloading `/dashboard` kept the session logged out.
- Cleanup: temp employee and its refresh tokens deleted from DB; seeded user names restored; no test
  complaint types left (`complaint_types` back to the 6 seeded rows).

## Task 16 — NotFound and explicit no-PWA decision

### Files created / modified

- Modified: `admin/test/ui-exports.test.mjs` (registers `pages/NotFoundPage.tsx: ['NotFoundPage']` and
  asserts `public/manifest.json` and `public/sw.js` do not exist)
- Created: `admin/README.md` documenting commands, structure, session rules and `Sin PWA en v1`
- `admin/src/pages/NotFoundPage.tsx` already existed from the scaffold (commit `eea6208`) and already met
  the spec: `h1` `Página no encontrada`, text `La dirección que buscas no existe o cambió de lugar.`,
  button `Volver al inicio` navigating to `homePathForRole(user?.role)` or `/login` without a session,
  centered layout with no overflow at 360. Left unchanged.
- `admin/DESIGN.md` already contained `Sin PWA en v1: no se crean manifest.json ni service worker.`
- No `public/manifest.json`, `public/sw.js` or `src/lib/pwa.ts` exist.

### Verification (Task 16)

- `npm test` — 90 tests, 90 pass, 0 fail.
- `npx tsc -b --noEmit` — exit 0.
- `npm run lint` — exit 0.
- `npm run build` — exit 0.
- Playwright:
  - Logged out `/ruta-inexistente` → `h1` `Página no encontrada`, text present, button
    `Volver al inicio`; at 360×800 `document.documentElement.scrollWidth === 360 === innerWidth`.
  - Clicking the button without session navigated to `/login`.
  - Logged in as admin, `/ruta-inexistente` also rendered the 404; `Volver al inicio` navigated to
    `/dashboard`.
- `impeccable detect` on new/related UI files: exit 0.

## Concerns

- The seeded DB currently has complaints only on type `Agua` (not on `Alumbrado` as the plan's example
  named). The 409 delete check was run against `Agua` (which has associated complaints) with identical
  behavior; `Alumbrado` was not modified.
- `ComplaintsPage` previously called `getComplaintTypes(true)` for its type filter, which would keep
  inactive types visible in `/complaints`; Task 14 changed it to `getComplaintTypes(false)` to satisfy
  the plan's explicit expectation. No other behavior of `ComplaintsPage` changed.
- `createComplaintType`/`updateComplaintType` gained optional `{ silentError }` in addition to the
  required `deleteComplaintType` option, so modal validation errors render inline instead of also firing
  the global toast; callers that omit the option keep prior behavior.
- `admin/src/pages/NotFoundPage.tsx` pre-existed, so the Task 16 test was green on first execution
  rather than red-first; the export and no-PWA assertions are in place and pass.
- Verification processes (backend 4010, Vite 5200) were stopped after checks; port 5173 remains occupied
  by an unrelated pre-existing process.
