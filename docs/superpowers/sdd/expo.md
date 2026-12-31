# SDD ledger — plan: docs/superpowers/plans/2026-12-30-expo-app.md

Repo: /Users/rodolfocantillana/proyectos/complaints-line (app en subcarpeta complaints-line/)
Spec: docs/superpowers/specs/2026-12-30-plataforma-quejas-design.md

## Setup rulings
- Ruling: se ejecuta en `main` sin worktree — repo personal de una sola rama; usuario aprobó construir. Costo si está mal: commits directos en main.
- Reconciliación con plan backend: `PATCH /auth/change-password` devuelve sesión nueva `{accessToken, refreshToken, user}`; el plan Expo ya usa `applySession(session)`.

## Progress
- [22:44] Expo Task 1: complete (commit a81be0d, checks pass; .env local sin /api/v1, se usa EXPO_PUBLIC_API_URL inline en verificación; nota: env-guard bloquea leer/escribir .env).
- [22:45] Expo Task 2: complete (commit e43c2df, 11/11 tests; script npm test = node --test directo, src/package.json type module; hex preexistente en ComplaintFormModal se va en Task 8).
- [22:46] Expo Task 3: complete (commit ed5d75a, 21/21 tests; mensaje de policy elegido por implementer, se alinea en UI).
