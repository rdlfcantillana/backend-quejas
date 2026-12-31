# SDD ledger — plan: docs/superpowers/plans/2026-12-30-api-nestjs.md

Repo: /Users/rodolfocantillana/proyectos/backend-quejas
Spec: docs/superpowers/specs/2026-12-30-plataforma-quejas-design.md

## Setup rulings
- Ruling: se ejecuta en `main` sin worktree — los repos del usuario son proyectos personales de una sola rama y el usuario aprobó construir directamente. Costo si está mal: commits directos en main, reversibles con git.
- Ruling: ejecución por lanes separadas (backend-quejas: API y luego admin; complaints-line: app Expo en paralelo). Sin worktree.
- Reconciliación inter-planes (aplicada a los planes antes de ejecutar):
  - `GET /users` acepta `deleted=true` (solo soft-deleted) y excluye soft-deleted cuando falta; se quitó `includeDeleted` del plan admin.
  - Shape de `GET /users/se/workload`: `{ id, name, lastname, email, counts: {PENDIENTE,EN_PROCESO,REALIZADO}, total }`.
  - `PATCH /auth/change-password` revoca refresh tokens y devuelve sesión nueva `{accessToken, refreshToken, user}` + cookie `ql_rt`; admin usa `setAuth(session.user, session.accessToken)`; Expo usa `applySession(session)`.
  - Mensaje neutral forgot-password: `Si el correo está registrado, recibirás un código de recuperación.`

## Progress
