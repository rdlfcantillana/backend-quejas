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
- [22:48] Backend Task 1: complete (commit 12a6977; scaffold nestjs + compose mysql; concern: stub prisma schema y scripts/.gitkeep añadidos).
- [22:48] Backend Task 2: complete (commit 96fa9a4; schema+migration+seed OK).
- [22:50] Backend Task 3: complete (commit fcb8388, 18 tests nuevos; unit total 21).
- [23:00] Backend Task 4: complete (commit 763e38b; 16 suites/59 unit + 7 e2e; envelope explícito en endpoints de tokens para evitar sanitize).
- [23:03] Backend Task 5: complete (commit 8c71c94; 76 unit + 6 users e2e).
- [23:09] Backend Task 6: complete (commit b340d73; 99 unit, 20 e2e).
- [23:13] Backend Tasks 7-8: complete (commits e689816, 256f29f; 125 unit, 27 e2e). Nota: interceptor trata claves 'message'/'data' como envelope; payloads de objeto único con 'message' se envuelven en {data}.
- [23:20] Backend Tasks 9-10: complete (commits 59898a1, 45376b7; 134 unit, 9 e2e; migración sin probar contra Mongo real; primer usuario en Railway se valida con Mongo productivo).
- [23:24] Backend Tasks 11-12: complete (commits 086462b, f6776cf; 134 unit, 36 e2e; legacy Express eliminado; puerto 4000 ocupado en esta máquina -> usar PORT=4010 local). Ruling: verificación local usa 4010 en vez de 4000.
- [23:35] Verificación independiente del controlador: tsc OK, eslint OK, jest 25 suites/134 tests OK.
- [23:50] Review final: 6 hallazgos (2 importantes, 4 menores) corregidos en 23ec058. Verificación independiente del controlador: tsc OK, eslint OK, jest 138/138, e2e 36/36 (quejas_test). Rulings: (1) login responde genérico ante usuario ausente/inactivo/eliminado/bloqueado con password incorrecta; cuenta bloqueada + password correcta sigue devolviendo ACCOUNT_LOCKED para no romper UX de desbloqueo; (2) mailpit local (sin SMTP_USER/PASS) cuenta como configurado; (3) proxy Vite vuelve a 4000 (el backend escucha en 4000 por default; 4010 fue workaround de esta máquina).
- [00:58] Realtime v2 (sockets): gateway Socket.IO + RealtimeService + wiring complaints/tipos/notificaciones (commit 638cfdb; 158 unit, 39 e2e). Verificación E2E Playwright dos rondas: propagación 60-110 ms admin y app; citas: docs/superpowers/sdd/screenshots/realtime/, realtime2/.
- [01:20] v2 pulido: socket auth movida a middleware (connect_error UNAUTHORIZED, commit d6d2ceb), CI workflow (60f5293). Verificación final: 161 unit / 42 e2e / tsc / eslint OK.
- [v3/rudolfdev] Backend: unread-count, reopen, history, messages, rating, analytics, export CSV (cb998a9; 181 unit, 48 e2e). Nota: e2e puede flakear en paralelo sobre quejas_test; usar --runInBand (CI actualizado). Flake observado 1 vez (47/48) y verde al reintentar.
- [v4/rudolfdev] Backend: prioridad/SLA, bulk, plantillas, auditoría, ajustes, notificaciones a soporte, exports, lastLoginAt (9be59f1; 232 unit, 59 e2e --runInBand).
- [v4/rudolfdev] Backend v4: prioridad/SLA, bulk, plantillas, auditoría, ajustes, notificaciones a soporte, exports, lastLoginAt (9be59f1) + fixes SUPPORT prioridad / settings público (a29eb80) + CSP img-src https para tiles (610d241). Verificación controlador: 236 unit, 59 e2e --runInBand, tsc/eslint OK.
- [v4e/rudolfdev] Regla: solo SE asignado cambia estado y responde (7cef620 + guard en servicio da6aae5; 238 unit, 62 e2e). Verificado en vivo con curl: admin 403 en status/responses, SE asignado 200/201.
- [v5/rudolfdev] ANULADA + CancelReason + cancel endpoint + dueAt recalculado al reabrir + analítica/export/vencidas excluyen anuladas (607099c; 260 unit, 67 e2e) + anuladas no bloquean SE (700c392). Verificación controlador OK.
- [ts/rudolfdev] Smoke exhaustivo de endpoints: backend/scripts/smoke-endpoints.ts (npm run smoke) 124 PASS / 0 FAIL contra API 4010, con negativos de rol y limpieza. Admin tests migrados de .mjs a .ts (194 verdes; commit a24771e).
