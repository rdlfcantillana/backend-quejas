# v5 Admin — Reporte de implementación

**Fecha:** 2026-12-31
**Rama:** `rudolfdev`
**Alcance:** Admin (`admin/`) para cierre administrativo `ANULADA`, motivo de anulación y estados/métricas asociados.

## Implementado

- **Tipos y etiquetas**
  - `ComplaintStatus` incluye `'ANULADA'` y nuevo tipo `CancelReason`.
  - `ComplaintListItem` incorpora `cancelledAt`, `cancelReason` y `cancelNote`; `ComplaintAnalytics` incorpora `anuladas`.
  - `STATUS_LABELS.ANULADA = 'Anulada'`, `STATUS_ORDER` termina en `ANULADA`, `statusBadgeTone('ANULADA') = 'neutral'`.
  - `CANCEL_REASON_LABELS` con los 5 motivos y helper `cancelReasonLabel` (fallback `—`); también `CANCEL_REASON_ORDER`.
  - Historial/auditoría: `complaint.cancel` → `'Anulada'`; `auditDescription` devuelve `Anulada: <motivo legible>` usando `details.reason`.
  - Helpers: `isOverdue` nunca marca vencida a `ANULADA`; `canRespond` devuelve `false` en `ANULADA`; nuevo `canCancelComplaint(status, role)` solo para ADMIN/SUPPORT en `PENDIENTE` o `EN_PROCESO`.
- **API**
  - `cancelComplaint(id, { reason, note? })` hace `POST /complaints/:id/cancel`, con opción `silentError`, tipado con `CancelComplaintInput`.
- **Bandeja (`ComplaintsPage`)**
  - Select de estado incluye `Anulada` vía `STATUS_ORDER`.
  - Chip `Anuladas` en la fila de filtros rápidos con conteo desde `porEstado` (opcional encadenado para tolerar ausencia).
  - Asignación deshabilitada en filas `ANULADA` (y `REALIZADO`), coherente con backend.
- **Detalle (`ComplaintDetailPage`)**
  - Botón peligroso `Anular queja` para ADMIN/SUPPORT cuando el estado es `PENDIENTE` o `EN_PROCESO`.
  - Nuevo `CancelComplaintModal` (`components/complaints/`): modales de motivo obligatorio (5 opciones), nota opcional ≤500 con contador, aviso exacto de SLA/métricas/no deshacer, confirmación `destructive` con loading, errores inline (`getErrorMessage`, `getFieldErrors`), toast `Queja anulada`, invalidación de listas/detalle/analítica y cierre.
  - En estado `ANULADA`: se ocultan Editar, Marcar como duplicada y Anular; prioridad deshabilitada; `AssignmentPanel` en solo lectura (muestra agente asignado si existe, sin botones) con aviso propio; `StatusPipeline` muestra los 3 pasos atenuados y bloque terminal `Queja anulada` con motivo legible, nota y fecha; se muestra `La queja está anulada.` en respuestas y el formulario queda oculto; calificación, mensajes e historial siguen visibles.
  - Fecha de anulación mostrada en metadatos del detalle.
- **Dashboard**
  - Tarjeta `Anuladas` en KPIs principales con `stats.porEstado.ANULADA ?? 0`.
  - Tarjeta `Anuladas` en analítica con `anuladas ?? 0` (sin NaN si falta el campo).
- **Mapa**
  - Color de marcador y leyenda para `ANULADA` con token `muted-foreground`; filtro de estado ya la incluye vía `STATUS_ORDER`.
- **Tests**
  - Actualizados `labels.test.mjs`, `status-flow.test.mjs`, `routing.test.mjs`, `v4-admin.test.mjs`, `v4b-admin.test.mjs`.
  - Nuevo `test/v5-admin.test.mjs` con pruebas puras (labels de motivos, tono neutral, `isOverdue(ANULADA)=false`, `auditDescription` de `complaint.cancel`, `canCancelComplaint`, terminalidad) y contratos de fuente para modal, detalle, pipeline, panel de asignación, bandeja y dashboard.

## Verificación

- `cd admin && npm test` → 194 tests, 194 pass, 0 fail.
- `cd admin && npx tsc -b --noEmit` → OK.
- `cd admin && npm run lint` → OK.
- `cd admin && npm run build` → OK (vite build exitoso).

## Concerns / notas

- Sin push (solo commit local en `rudolfdev`).
- `StatusPipeline` usa una lista lineal local de 3 pasos (`PIPELINE_STEPS`) para no pintar `ANULADA` como cuarto paso; `STATUS_ORDER` sigue incluyendo `ANULADA` al final para filtros/selects.
- El select de prioridad permanece visible pero deshabilitado en `ANULADA` (además de ocultarse las acciones de edición/duplicado/anulación).
- `canRespond` ahora bloquea también `ANULADA` además de mantener la regla solo-SE-asignado.
