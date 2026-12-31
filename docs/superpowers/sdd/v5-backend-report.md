# v5 Backend Report — ANULADA y recálculo de SLA al reabrir

## Estado
COMPLETADO. Implementado en rama `rudolfdev`, sin push.

## Commit
- `607099c` — `feat(complaints): estado ANULADA con motivo y recálculo de SLA al reabrir`

## Cambios realizados
- **Migración Prisma** `20261231162315_v5_anulada`:
  - `ComplaintStatus` agrega `ANULADA`.
  - Nuevo enum `CancelReason` con los 5 motivos.
  - `Complaint`: `cancelledAt`, `cancelReason`, `cancelNote`.
  - Migración aplicada en `quejas` (`migrate dev`) y `quejas_test` (`migrate deploy`). Cliente generado actualizado.
- **Endpoint** `POST /api/v1/complaints/:id/cancel` (`ADMIN`, `SUPPORT`):
  - Body `{ reason: CancelReason, note?: string <= 500 }` con validación DTO.
  - Solo desde `PENDIENTE` o `EN_PROCESO`; si no, 409 `Solo se puede anular una queja pendiente o en proceso`.
  - Setea `status=ANULADA`, `cancelReason`, `cancelNote ?? null`, `cancelledAt=now`; no toca `resolvedAt`.
  - Auditoría `complaint.cancel` con `{ from, reason }`.
  - Notificaciones a ciudadano (`Tu queja fue anulada: <motivo legible>.`) y al SE asignado si existe (`La queja asignada fue anulada: <motivo legible>.`).
  - Emite `complaint.updated` (evento existente) a staff + dueño + asignado con `status: 'ANULADA'`.
  - Devuelve detalle.
- **SLA y reglas derivadas**:
  - `reopen` recalcula `dueAt = computeDueAt(priority, now)` (fallback `MEDIA`), lo persiste y lo incluye en `complaint.updated`.
  - `isOverdue` y filtros `overdue` solo aplican a `PENDIENTE`/`EN_PROCESO`; `ANULADA` nunca vence.
  - Detalle/listas incluyen `cancelledAt`, `cancelReason`, `cancelNote`.
  - Filtro `status=ANULADA` funciona; `unassigned=true` excluye `ANULADA`; `overdue=true` excluye `ANULADA`.
  - Analítica: `porEstado.ANULADA`, nuevo `anuladas`; `vencidas`, `sinAsignar.total/masAntiguas` y `porAgente.asignadas/vencidas` excluyen `ANULADA`; `porTipo`/`topCiudadanos` sin cambios; promedios sin cambios. Export analítica incluye fila `anuladas`.
  - Export CSV de quejas agrega columna final `motivo_anulacion` con etiqueta legible o vacío.
  - `CANCEL_REASON_LABELS` en español; `STATUS_LABELS.ANULADA = 'Anulada'`.
  - Bulks `bulk-assign`/`bulk-unassign` omiten `ANULADA` (skipped); `bulk-delete` sí la soft-deletea.
  - Bloqueo en `ANULADA`: `edit`, `duplicate`, `assign`, `unassign`, `addResponse` responden 409 `La queja está anulada`; `changeStatus` sin transiciones salientes (403); `reopen` 409.
  - Historial mantiene `action` crudo; etiquetas/descripciones corresponden al admin.
- **Tests**:
  - Nuevo unit `complaints.service.v5.spec.ts` cubriendo etiquetas, cancel válido, notificaciones/emisión, auditoría, estados inválidos, reopen con SLA exacto, bloqueos, filtros, export CSV, analítica y bulks.
  - Nuevo e2e `test/v5.e2e-spec.ts` cubriendo cancel ADMIN/SUPPORT, roles 403, estados 409, motivo inválido/nota larga 400, notificaciones persistidas, historial/detalle/lista, reopen con `dueAt` recalculado, analítica/filtros/export, bulks y acciones bloqueadas.
  - Tests existentes actualizados (getStats, reopen payload `dueAt`, analytics `ANULADA`/`anuladas`, CSV header con `motivo_anulacion`, filtros `overdue`/`unassigned`).

## Verificación
- `npx tsc --noEmit -p tsconfig.json`: OK.
- `npx eslint "src/**/*.ts" "test/**/*.ts" --max-warnings=0`: OK.
- Unit `npx jest --silent`: **37 suites, 258 tests passed**.
- E2E `DATABASE_URL=...quejas_test JWT_SECRET=... npx jest --config ./test/jest-e2e.json --runInBand`: **11 suites, 67 tests passed**.

## Preocupaciones / notas
- `getStats.sinAsignar` también excluye `ANULADA` (por consistencia con analítica; el plan solo lo exigía para analytics). Test actualizado.
- `users.service.assertNoOpenComplaints` sigue contando `ANULADA` como abierta para impedir borrar usuario; no forma parte del alcance del plan y no se modificó.
- Sin cambios en `admin/` ni `app`. Sin push.
