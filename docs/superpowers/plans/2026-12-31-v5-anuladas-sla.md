# v5 — Cierre administrativo "sin proceder" (ANULADA) y SLA al reabrir — Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nuevo estado terminal `ANULADA` con motivo (para que una queja no cuente sin marcarla resuelta ni borrarla) y recálculo de SLA al reabrir. Backend-quejas (backend + admin) y complaints-line (app). Rama `rudolfdev`.

**Spec:** ../../specs/2026-12-30-plataforma-quejas-design.md

## Global Constraints
- Español LATAM; envelope estándar; sin `passwordHash`; sin tokens en logs. Tests verdes en las tres piezas.
- Solo el SE asignado cambia estado y responde; anular es acción de ADMIN y SUPPORT (no SE, no CIUDADANO).
- Historial/auditoría/notificaciones/socket para anulaciones y reaperturas.

## Modelo (migración Prisma)
```prisma
enum ComplaintStatus { PENDIENTE EN_PROCESO REALIZADO ANULADA }
enum CancelReason { DUPLICADA NO_PROCEDE FUERA_DE_ALCANCE RETIRADA_POR_CIUDADANO OTRO }

model Complaint {
  cancelledAt DateTime?
  cancelReason CancelReason?
  cancelNote String? @db.Text
}
```
- ANULADA es terminal: sin transiciones salientes (ni reabrir ni cambiar estado ni asignar/desasignar ni responder ni duplicar).

## Backend (`/api/v1`)
| Método | Ruta | Roles | Reglas |
|---|---|---|---|
| POST | `/complaints/:id/cancel` | ADMIN, SUPPORT | Body `{ reason: CancelReason, note?: string (≤500) }`. Solo `PENDIENTE` o `EN_PROCESO` (si no → 409 `Solo se puede anular una queja pendiente o en proceso`). Setea `status=ANULADA`, `cancelReason`, `cancelNote ?? null`, `cancelledAt=now`; `resolvedAt` intacto (no aplica, queda null). Audit `complaint.cancel` `{ from: statusAnterior, reason }`. Notifica al ciudadano (`Tu queja fue anulada: <motivo legible>.`) y al SE asignado si existe (`La queja asignada fue anulada: <motivo legible>.`). Emite `complaint.updated` a staff + dueño + asignado. Devuelve detalle. |

Reglas derivadas:
- **Reabrir** (`POST /complaints/:id/reopen`): recalcula `dueAt = computeDueAt(priority, now)` (y lo emite en el updated payload `dueAt`). Sigue siendo solo dueño CIUDADANO y solo desde REALIZADO (ANULADA no reabre).
- **Vencida / overdue**: `dueAt < now && status in (PENDIENTE, EN_PROCESO) && deletedAt == null` (ANULADA nunca vence). Filtro `overdue=true` igual.
- **Detalle/lista**: incluyen `cancelledAt`, `cancelReason`, `cancelNote`.
- **Lista**: filtro `status=ANULADA` funciona; `unassigned=true` excluye ANULADA.
- **Analítica**: `porEstado` incluye `ANULADA`; nuevo campo `anuladas: number`; `vencidas` y `sinAsignar.total/masAntiguas` excluyen ANULADA; `porAgente.asignadas/resueltas/vencidas` excluyen ANULADA; `promedioResolucionHoras`/`promedioCalificacion` no cambian (solo REALIZADO/calificadas). `porTipo` incluye todas (o excluye anuladas? — incluir todas no borradas; `topCiudadanos` incluir).
- **Export CSV quejas**: agrega columna `motivo_anulacion` al final (valor legible o vacío).
- **ETIQUETAS motivo legible** (backend para mensajes/CSV): DUPLICADA='Duplicada', NO_PROCEDE='No procede', FUERA_DE_ALCANCE='Fuera de alcance', RETIRADA_POR_CIUDADANO='Retirada por el ciudadano', OTRO='Otro'.
- **Bulks**: `bulk-assign/bulk-unassign` omiten ANULADA (skipped); `bulk-delete` sí la borra (soft).
- **Prioridad**: PATCH edit permitido en ANULADA? no: 409 al editar queja anulada (`La queja está anulada`). Assign/unassign/duplicate sobre ANULADA → 409/400 consistente.
- History label/description: action `complaint.cancel` → label 'Anulada' y descripción `Anulada: <motivo legible>`. `complaint.reopen` descripción actual + ok.
- Tests unit + e2e para todo (cancel ok/denied por estado/rol/motivo inválido/nota larga, reopen recalcula dueAt y emite, overdue excluye anuladas, analytics anuladas, filtros, export column, bulk skipped, editar/anular bloqueado).

## Admin
- Tipos/estados: `ComplaintStatus` incluye `'ANULADA'`; `CancelReason` y labels (`CANCEL_REASON_LABELS`); `STATUS_LABELS.ANULADA = 'Anulada'`; `statusBadgeTone('ANULADA') = 'neutral'`; `STATUS_ORDER` incluye ANULADA al final; detalle types con `cancelledAt`, `cancelReason`, `cancelNote`.
- `api/complaints.ts`: `cancelComplaint(id, { reason, note? })` → POST cancel.
- Bandeja: filtro de estado incluye Anulada; chip "Anuladas"? (con conteo si el backend lo provee vía stats porEstado ya existe `porEstado` en analytics; usar chips existentes de estado + no hace falta chip extra si el select de estado la incluye; añadir el chip "Anuladas" solo si ya hay fila de chips por estado → sí, agregar chip).
- Detalle: botón "Anular queja" (ADMIN/SUPPORT) visible si status PENDIENTE o EN_PROCESO → modal `CancelComplaintModal` (select motivo con labels + textarea nota opcional ≤500 con contador + confirmación "Anular queja" peligrosa); acción llama endpoint, toast "Queja anulada", invalida queries. Si la queja está ANULADA: bloquear acciones (ocultar/disable: Editar, Duplicar, Asignar/Reasignar/Desasignar/menor carga, "Anular"), StatusPipeline muestra paso final "Anulada" + bloque con motivo legible y nota; panel de asignación en solo lectura con agente si quedó asignado; respuestas/formulario en solo lectura (ya solo SE); Calificación sigue visible si existe; Historial incluye la entrada "Anulada: motivo".
- StatusPipeline: manejar estado ANULADA (3 pasos + estado terminal distinto: mostrar banda/aviso "Queja anulada — motivo" en vez de stepper activo, o stepper con paso 4 "Anulada" tachado/neutro; decide e implementa manteniendo a11y y tokens).
- Dashboard: tarjeta "Anuladas" (analytics.anuladas) o integrarla en porEstado; tablas de vencidas/sin asignar ya excluyen; barra por tipo sigue.
- Labels de historial/auditoría: añadir `complaint.cancel` → 'Anulada' (y descripción en `auditDescription`: `Anulada: <motivo legible>`).
- Tests node --test actualizados + nuevos; `tsc -b --noEmit`, `lint`, `build`.

## App Expo (`complaints-line`)
- `src/lib/status.js`: presentación para `ANULADA` (label 'Anulada', tono neutro/gris) y helper `cancelReasonLabel(reason)` con los 5 motivos.
- Tarjeta de queja: si `status === 'ANULADA'` mostrar badge Anulada + texto "Motivo: <label>" y `cancelNote` si existe; ocultar botones Calificar / Reabrir queja / Comentar (solo aplican a REALIZADO/otras); no mostrar valoración si no aplica.
- `api/complaints.js`: `getMyComplaints` ya trae los campos nuevos (sin cambios de contrato). Si hace falta un wrapper, no: solo UI.
- Tests puros: `getStatusPresentation('ANULADA')`, `cancelReasonLabel` para los 5 + desconocido → 'Otro'/'—'; `npm test` verde; export web (`EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo export --platform web --clear`).

## Verificación final (controlador)
- Backend unit+e2e `--runInBand`; admin tests/tsc/lint/build; app tests+export.
- Rebuild/restart API 4010 + admin 5199; Playwright: soporte anula una queja (motivo + nota) → desaparece de vencidas/sin asignar, aparece como Anulada en bandeja/detalle/historial; SE no ve botón anular; admin no puede anular una REALIZADO; app ciudadana muestra Anulada + motivo y sin botones de calificar/reabrir; reabrir una realizada recalcula dueAt (no nace vencida); analítica suma anuladas.
- Docs: ledger + commits + push `rudolfdev`.
