# Tasks 8–9 report — theme/router/shell and login/password recovery

**Status:** COMPLETE
**Branch:** `main`

## Commits

- `e0afd51` — `feat(admin): router, role-protected shell, sidebar/header and theme store` (Task 8)
- `eea6208` — `feat(admin): login page, password recovery dialog and forced password change` (Task 9)

## Task 8 — Theme, router, layouts and role routes

### Files created / modified

- Created: `admin/src/stores/theme.store.ts`
- Created: `admin/src/lib/complaints.ts`
- Created: `admin/src/components/layout/nav-config.ts`
- Created: `admin/src/components/layout/ProtectedRoute.tsx`
- Created: `admin/src/components/layout/MainLayout.tsx`
- Created: `admin/src/components/layout/Sidebar.tsx`
- Created: `admin/src/components/layout/Header.tsx`
- Created: `admin/src/components/layout/ThemeToggle.tsx`
- Created: `admin/src/pages/NotFoundPage.tsx`
- Created: `admin/test/routing.test.mjs`
- Modified: `admin/src/App.tsx`
- Modified: `admin/src/main.tsx`

### Implementation notes

- `theme.store.ts` uses zustand `persist` with key `ql-theme`, applies the stored/system theme at module import and on rehydration, and listens to `prefers-color-scheme` changes while mode is `system`. `main.tsx` imports the store before rendering.
- `lib/complaints.ts` is pure (relative type-only imports, erasable TS) with `allowedStatusTransitions`, `canRespond`, `canUnassign` and `buildComplaintsQuery` in the declared field order (empty values omitted, `q` trimmed).
- `nav-config.ts` exports `NavItem`, `NavSection`, `getNavSections(role)`, `PAGE_TITLES`, `getPageTitle(pathname, role)` with the exact ADMIN / SUPPORT / SE menus from the plan (SE shows "Mis quejas" and "Mi perfil").
- `ProtectedRoute` gates on hydration/bootstrap with `LoadingState`, redirects unauthenticated users to `/login` with `state.from`, redirects `mustChangePassword` users to `/profile`, and redirects unauthorized roles to `homePathForRole(user.role)`.
- `MainLayout` renders `Sidebar` + `Header` + the specified `<main data-scroll-region ...>` with `div.page-enter` and a nested `Suspense` with `LoadingState`; updates `document.title`.
- `Sidebar` is a collapsible rail persisted in `ql-sidebar-collapsed`, has a mobile overlay with Escape/body-scroll lock, `NavLink` items, textual "Línea de Quejas" brand with `Megaphone` and "Panel administrativo" subtitle, and footer initials + full name + role. With `mustChangePassword` only "Mi perfil" is shown.
- `Header` has the mobile menu button (`aria-label="Abrir menú"`), page title, `ThemeToggle`, and an account menu (`role="menu"`, `aria-haspopup`) with name, email, role badge, "Mi perfil", "Cambiar contraseña" and "Cerrar sesión" (`try { await authApi.logout() } catch {} finally { logout() }`).
- `ThemeToggle` cycles `light → dark → system` with `Sun`/`Moon`/`Monitor`, `aria-label` and `title` using the current mode.
- `App.tsx` configures `QueryClient` with `{ retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 }`, `Toaster` with the specified props, `BrowserRouter`, `ScrollToTop`, `SessionRedirect`, bootstrap + keep-alive effect, lazy `NotFoundPage`, and the protected shell with all declared routes. Role gates are applied per route. Pages for Tasks 10–15 are local stubs in `App.tsx`; Task 8's temporary `LoginPage` stub was replaced by the real page in Task 9.
- `NotFoundPage` renders `PageHeader title="Página no encontrada"` + copy + "Volver al inicio" navigating to `homePathForRole(user.role)` or `/login` without a session.

### TDD evidence (Task 8)

1. Wrote `admin/test/routing.test.mjs` first.
2. `cd admin && npm test` — failed (`test/routing.test.mjs` suite failed, missing `lib/complaints.ts`).
3. Implemented the task files; adjusted JSX route `path` attributes to single quotes so the literal route tokens required by the plan are present.
4. `cd admin && npm test` — 68 tests, 68 pass, 0 fail.
5. `cd admin && npx tsc -b --noEmit` — exit 0.
6. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`).
7. `cd admin && npm run build` — exit 0, Vite build succeeded.

### Browser verification (Task 8)

Dev server was started on port 5199 (port 5173 is occupied by an unrelated `nx-ads-frontend` Vite server on this machine):

- `browser_navigate http://localhost:5199/dashboard` without session → final URL `http://localhost:5199/login`.
- `browser_resize 360×800` → `document.documentElement.scrollWidth === 360` and `window.innerWidth === 360`.
- `browser_emulate_media({ reducedMotion: 'reduce' })` → `getComputedStyle(document.querySelector('.page-enter')).animationName === 'none'`.

## Task 9 — LoginPage, recovery dialog, forced ChangePasswordModal

### Files created / modified

- Created: `admin/src/pages/login/LoginPage.tsx`
- Created: `admin/src/components/auth/ForgotPasswordDialog.tsx`
- Created: `admin/src/components/auth/ChangePasswordModal.tsx`
- Created: `admin/test/login.test.mjs`
- Modified: `admin/src/App.tsx` (eager real `LoginPage` connected; stub removed)
- Modified: `admin/src/components/layout/Header.tsx` ("Cambiar contraseña" now opens `<ChangePasswordModal forced={false}/>` as required by Task 8's Header contract once Task 9 exists)

### Implementation notes

- `LoginPage` uses react-hook-form + zod from `@/lib/zod` (`identifier` trim/min 3 `'Ingresa tu correo o CI'`, `password` min 1 `'Ingresa tu contraseña'`), `authApi.login({ identifier, password })`, `setAuth(user, accessToken)` ignoring `refreshToken`, `mustChangePassword` → `/profile`, otherwise `homePathForRole(user.role)` with `replace`. API errors render inline in `role="alert"` via `getErrorMessage`, field errors via `getFieldErrors`. Includes brand with `Megaphone` + "Línea de Quejas", `h1` "Inicia sesión", subtitle "Panel administrativo de Línea de Quejas", labels "Correo o CI" / "Contraseña", `autoComplete="username"` / `"current-password"`, `isLoading` button "Entrando…", and "¿Olvidaste tu contraseña?" opening the dialog. No registration.
- `ForgotPasswordDialog` has steps `email` / `code`. Email validates and calls `authApi.forgotPassword(email)`; network/429 errors render inline, all other responses advance to `code` with the neutral `role="status"` notice `Si el correo está registrado, recibirás un código de recuperación.`. Code step has code (`inputMode="numeric"`, `autoComplete="one-time-code"`, `maxLength={6}`, digits-only), new password and confirmation with mismatch (`Las contraseñas no coinciden`) and policy (`PASSWORD_POLICY_MESSAGE`) checks; calls `verifyResetCode({ email, code })` then `resetPassword({ token: resetToken, newPassword })`; success shows toast `Contraseña actualizada. Ya puedes iniciar sesión.` and closes.
- `ChangePasswordModal` has fields "Contraseña actual", "Nueva contraseña", "Confirmar nueva contraseña", live `getPasswordChecks` checklist with `Check`/`X` icons plus visible text and screen-reader state, `submitOnModifier`, and `authApi.changePassword`. Success calls `setAuth(session.user, session.accessToken)` (ignores `refreshToken`), shows toast `Contraseña actualizada correctamente`, resets fields, calls `onSuccess?.()`, then navigates to `homePathForRole(session.user.role)` when `forced` or closes otherwise. 401/`INVALID_CREDENTIALS` renders inline `La contraseña actual no es correcta.`; other errors use `getErrorMessage`.
- Forced mode renders a separate `Modal` branch containing literal `dismissible={false}`, title "Cambia tu contraseña", description "Por seguridad, define una contraseña nueva antes de continuar.", no close X and no Cancelar button.

### TDD evidence (Task 9)

1. Wrote `admin/test/login.test.mjs` first.
2. `cd admin && npm test` — failed with `ENOENT` for the three new source files.
3. Implemented the three files, connected real `LoginPage` in `App.tsx`, wired Header menu item to `ChangePasswordModal`.
4. `cd admin && npm test` — 71 tests, 71 pass, 0 fail.
5. `cd admin && npx tsc -b --noEmit` — exit 0.
6. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`).
7. `cd admin && npm run build` — exit 0, Vite build succeeded.

### Browser verification (Task 9)

Backend was started locally from `backend/dist/src/main.js` on port 4010 against MySQL on `127.0.0.1:13308` (seeded accounts verified in DB). Because the committed Vite proxy targets `http://localhost:4000`, which is occupied by an unrelated Docker service on this machine, a temporary local Vite config on port 5198 proxying `/api` to `http://localhost:4010` was used and deleted afterwards.

- `http://localhost:5198/login` with `admin@quejas.local / Admin12345!` → navigated to `/dashboard`.
- Reloaded `/dashboard` → stayed on `/dashboard` with session restored from HttpOnly cookie; `ql-auth` persisted state contains only `user` (no `accessToken`/`refreshToken`).
- `ciudadano@quejas.local / Ciudadano12345!` → stayed on `/login`, inline alert text `Solo personal autorizado`.
- "¿Olvidaste tu contraseña?" with `noexiste@quejas.local` → advanced to code step with neutral notice `Si el correo está registrado, recibirás un código de recuperación.` and the code/new/confirm fields.
- Mobile 360×800 on login → `scrollWidth === innerWidth`.
- `browser_console_messages`: no tokens and no application `console.error`; the only two error entries were Chromium's network resource messages for expected HTTP responses (`401` initial `/auth/refresh` without cookie and `403` rejection of the `CIUDADANO` admin login).

## Concerns / notes for later tasks

- **SE sidebar mismatch with Task 10 verification text:** Task 8 explicitly specifies SE nav as "Mis quejas" + "Mi perfil" (no Dashboard), which was implemented exactly. Task 10's Playwright step expects SE sidebar to show "Dashboard", "Mis quejas", "Mi perfil". That later task must reconcile either the SE nav config or that assertion.
- **Vite proxy target vs local environment:** committed `admin/vite.config.ts` targets `http://localhost:4000` (and the scaffold test asserts that URL), but port 4000 on this machine is an unrelated Docker service while the quejas backend was verified on 4010. Task 17's local verification will need the backend reachable on 4000 or a deliberate proxy/config change (which would also require updating `scaffold.test.mjs`).
- **Header wiring:** Task 9 commit includes the `Header.tsx` change so "Cambiar contraseña" opens `ChangePasswordModal` as described in Task 8's Header contract; Task 15's listed Header work should only need to verify/retain this.
- Task 9 browser verification covered the nonexistent-email neutral path for recovery; the full real-code email/reset completion path was not exercised end to end because no SMTP inbox is available locally.
