# SDD ledger — plan: docs/superpowers/plans/2026-12-30-admin-panel.md

Repo: /Users/rodolfocantillana/proyectos/backend-quejas (app en admin/)
Spec: docs/superpowers/specs/2026-12-30-plataforma-quejas-design.md

## Setup rulings
- Ruling: ejecución en main sin worktree (repo personal de una rama). Costo si está mal: commits directos en main, reversibles.
- Plan reconciliado antes de ejecutar: `GET /users` usa `deleted=true` (sin `includeDeleted`); `GET /users/se/workload` devuelve `{ id, name, lastname, email, counts: {PENDIENTE,EN_PROCESO,REALIZADO}, total }`; `PATCH /auth/change-password` devuelve sesión nueva y el admin aplica `setAuth(session.user, session.accessToken)`.
- Puerto API local: 4000 (el backend escucha en 4000); proxy Vite apunta a http://localhost:4000.

## Progress
- [admin Task 1] complete (commit 05e4aa5, 5/5 tests, tsc/oxlint/build ok).
- [23:29] admin Task 2: complete (commit 51b2f16, 9/9 tests, build/tsc/lint ok; contraste AA verificado en navegador).
- [23:33] admin Tasks 3-4: complete (commits 8cd9312, 89c9ddf; 32/32 tests, tsc/lint/build ok).
- [23:37] admin Tasks 5-7: complete (commits 18d9ccb, de6406d, 5934409; 61/61 tests).
- [23:20] admin Tasks 8-9: complete (commits e0afd51, eea6208; 71/71 tests; Playwright ok). Rulings: (a) se agrega ítem "Dashboard" en nav de SE (spec §8: /dashboard es para todos los roles; homePathForRole SE sigue /my-complaints); (b) proxy Vite apunta a http://localhost:4000 (el backend escucha en 4000); (c) Header "Cambiar contraseña" ya cableado en Task 9, Task 15 solo agrega la página de perfil.
- [23:54] admin Tasks 10-11: complete (commits 94bcd1e, 228ca97; 78/78 tests; Playwright ok; 5173 ocupado, verificación en 5199).
- [00:03] admin Tasks 12-13: complete (commits 8a9885c, 3598794; 83/83 tests; Playwright ok en 5200; /profile stub hasta Task 15).
- [00:11] admin Tasks 14-16: complete (commits 7ae777e, 24c84e7, 1e4acde; 90/90 tests; impeccable detect exit 0; modal forzado no descartable verificado).
- [23:35] admin Task 17: complete (commits 0a3f6d7, b9fec30; 90/90 tests, tsc/lint/build ok; Playwright completo 360/768/1280, temas, reduced-motion, teclado; 42 capturas en docs/superpowers/sdd/screenshots/task17/; impeccable detect: único hallazgo overused-font Plus Jakarta Sans, justificado por spec §8.1). Verificación independiente del controlador: tsc/lint/test/build ok.
- [23:50] Fixes de review en 23ec058 (proxy Vite 4000, change-password fuera de refresh, tipo de addComplaintResponse). Verificación controlador: tsc, lint, 90/90 tests, build OK.
- [00:58] Realtime v2: socket.io-client + invalidación de queries + proxy /socket.io ws:true + refetchInterval 60s (commit 5357858; 96/96 tests).
- [01:20] v2: campana de notificaciones + indicador conexión + reconexión con token (d343a3e) y fixes de panel móvil/offline inmediato (b14db35). Verificación final: 107/107, tsc/lint/build OK. Base local limpiada de datos de prueba (28 quejas y 3 usuarios).
- [v3/rudolfdev] Admin: historial, mensajes y calificación en detalle, analítica en dashboard, rango fechas y export CSV (b623517; 118 tests, tsc/lint/build OK).
- [v3] fix(admin): analítica del dashboard sin desborde a 360px (6e66037; min-w-0/grid-cols-1; scrollWidth 360 verificado; 118/118). Playwright v3 E2E: 9/10 PASS y el 10 tras fix. Datos de prueba V3 borrados de la DB local.
- [v4/rudolfdev] Admin v4: banda operativa (sort, filtros, chips, bulk, badges prioridad/SLA), detalle (editar, duplicar, plantillas en respuesta, menor carga), dashboard con rango/analítica ampliada, usuarios (último acceso, ver quejas, forzar cambio, cerrar sesiones, export), notificaciones (página + campana navegable), plantillas, auditoría, ajustes + branding, error boundary (59239bb); mapa Leaflet + PWA + command palette + CSP tiles (610d241); fix clic marcador (b372f34). Verificación: 156/156, tsc/lint/build OK; Playwright v4 16/16 (1 skip error boundary). DB local limpiada (V4x, templates test, se mustChangePassword restaurado).
- [v4c/rudolfdev] Auditoría legible: auditDescription() en lib/audit.ts, Detalle en frases + <details> Ver datos, entidad Complaint enlaza al detalle, Historial del detalle muestra descripción; tests 167; commit f3c519e.
- [v4d/rudolfdev] Rediseño detalle de queja (3138722): StatusPipeline (stepper 3 pasos con fechas + SLA + acción primaria + select admin), AssignmentPanel (agente con iniciales, carga, asignada hace X, asignar/reasignar/desasignar/al de menor carga), cabecera compacta, cockpit de 2 columnas, orden del cuerpo. 180/180 tests, tsc/lint/build OK, Playwright 22/22 (360/1280, claro/oscuro), capturas v4d.
- [v4e/rudolfdev] Admin: allowedStatusTransitions/canRespond solo SE asignado (356faf0); StatusPipeline sin selector admin, notas de solo lectura por rol; formulario de respuesta solo SE asignado; 182 tests, tsc/lint/build OK.
- [v5/rudolfdev] Admin ANULADA: modal Anular con motivo/nota, estados en bandeja/detalle, pipeline terminal, tarjeta Anuladas, audit description (e5957cc; 194 tests, tsc/lint/build OK).
- [diseño/rudolfdev] Nueva identidad cívica: petróleo #0e4f55 + caléndula #c07a00, papel verde-gris, dark diseñado, Public Sans + IBM Plex Mono (b6d5570). 194/194, tsc/lint/build OK, Playwright 360/768/1280 claro/oscuro sin desbordes, impeccable 1 hallazgo justificado (Leaflet Helvetica). DESIGN.md actualizado; reporte design-admin-report.md.
- [diseño2/rudolfdev] Segunda pasada de pulido (9caaf2f): dashboard reagrupado (panel de situación + últimas quejas arriba + analítica compacta), skeletons con forma real, bandeja con filtros en 2 filas y cabecera sticky, detalle con hilos diferenciados e historial deduplicado, toasts/tokens, audit con filtros consistentes, 404 editorial, mapa dark. 194/194, tsc/lint/build OK; Playwright 12 rutas x 360/768/1280 x claro/oscuro sin desbordes; impeccable 1 justificado; 88 capturas en design-admin2.
