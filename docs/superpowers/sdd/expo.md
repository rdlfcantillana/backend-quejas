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
- [22:48] Expo Task 4: complete (commit e85708f, 31/31 tests; pantallas viejas aun importan ciudadanoApi, se reescriben en Tasks 6-10).
- [22:49] Expo Task 5: complete (commit 6549aa6, 31/31). Ruling: claves legadas de AsyncStorage se limpian con literales en constante; el grep check de Task 5.3 se interpreta como no usar esas claves como estado. login devuelve undefined OK.
- [22:50] Expo Task 6: complete (commit 9fa1044, 31/31; check 6.3 'initialRoute' contradice initialRouteName requerido: ruido, no defecto).
- [22:51] Expo Task 7: complete (commit f822f09, 31/31, babel ok).
- [22:53] Expo Task 8: complete (commit 3759eea, 31/31).
- [22:54] Expo Tasks 9-10: complete (commits b7a9741, d8f4f89; 31/31). Task 11 pendiente de backend local.
- [23:10] Expo Task 11: complete (commits 26af832, 92d7d53; 31/31 tests; export web OK; E2E Playwright en 360x800 y 768x1024, 13 capturas en docs/superpowers/sdd/screenshots/task11/). Ruling: mensaje de rechazo a no-ciudadano mostrado tal cual lo da el backend ('Esta app es solo para ciudadanos'); el literal del plan ('Esta app es para ciudadanos') era aproximación. Ruling: CORS local del export se resolvió con FRONTEND_URL=http://localhost:8090 (default solo 5173). Cubierto: registro, login, rechazo no-ciudadano, crear queja, lista, respuestas (vacío), perfil, cambio de contraseña, logout, re-login, restore por refresh.
- Nota pendiente: respuestas con datos reales y complaint nulo no ejercitadas en E2E (solo estado vacío); cubierto por revisión de código y test de apiError.
- [23:35] Verificación independiente del controlador: git log confirma 13 commits de la lane; export web y E2E reportados en task 11.
- [23:50] Review final: 7 de 8 hallazgos corregidos en 4c5ce34. Ruling: ubicación pasa a ser opcional al enviar (API la acepta opcional; web/permiso denegado no puede bloquear el envío) — desvía de la nota §11 del spec. Pendiente manual: complaints-line/.env tiene EXPO_PUBLIC_API_URL sin /api/v1 y env-guard bloquea editarlo. Verificación controlador: npm test 31/31.
- [00:58] Realtime v2: cliente socket.io-client + recarga silenciosa por evento (commit a5d0246; 37/37 tests). Export web para pruebas: EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo export --platform web --clear (el .env local pisa la variable inline y apunta a railway sin /api/v1).
- [01:20] v2: tab Avisos con badge + reconexión con token renovado (9070fe8). Verificación final: 46/46. Export web: bundle apuntando a 4010.
- [v3/rudolfdev] App: reabrir, calificar, comentar, unread-count (9c29c38; 53 tests, export web OK).
- [v4] Sin cambios en la app; suite 53/53 verde con backend v4. Avisos sigue recibiendo notificaciones nuevas (soporte/admin reciben adicionales propias).
- [v5/rudolfdev] App Anulada: badge + motivo/nota, sin botones de calificar/reabrir/comentar (9c3882b; 56 tests, export web OK).
- [diseño/rudolfdev] App: identidad cívica petróleo #0E4F52 + marigold #E8A21C sobre papel #F4EFE4, dark por useColorScheme, sistema tipográfico, pulido de componentes/pantallas (46ae5ed). 56/56, export web OK, 29 capturas 360/390 claro/oscuro, AA 82 pares, impeccable 0 hallazgos; reporte design-app-report.md.
- [ts/rudolfdev] App Expo migrada a TypeScript estricto: 43 TS/TSX + App.tsx + 9 tests .ts, tipos de contrato en src/types.ts, navegación tipada, tsconfig; tsc limpio, 56/56, export web OK (commit 1f3cf43). Playwright E2E sobre la app TS contra backend: 6/6 PASS (login, crear queja, registro, realtime asignación/estado/respuesta, calificar, reabrir, admin detalle), 0 errores de consola.
