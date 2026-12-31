# v3 Admin — Reporte de implementación

**Rama:** `rudolfdev`
**Fecha:** 2026-12-31
**Commit:** feat(admin): historial, mensajes y calificación en detalle, analítica en dashboard, rango de fechas y export CSV

## Qué se implementó

### 1. Contador de notificaciones no leídas
- `admin/src/api/notifications.ts`: nuevo `getUnreadCount(): Promise<number>` contra `GET /notifications/unread-count` (lee `data.count`, tolera envoltura anidada y valores inválidos).
- `admin/src/components/layout/NotificationBell.tsx`:
  - Query independiente `['notifications-unread']` con `refetchInterval: 60_000`.
  - El badge y el texto "N sin leer" usan el contador del backend; se dejó de contar sobre la primera página de la lista.
  - `markNotificationRead` y `markAllNotificationsRead` invalidan `['notifications-unread']` y `['notifications']`.

### 2. Mapeo de eventos realtime
- `admin/src/api/realtimeEvents.ts`:
  - `REALTIME_EVENTS` incluye `complaint.message.created` (6 eventos).
  - `complaint.created`, `complaint.updated`, `complaint.response.created` y `complaint.message.created` invalidan `[['complaints'], ['complaint'], ['analytics']]`.
    - `complaints` cubre lista, stats y detalle (`['complaints', 'detail', id]`).
    - `complaint` cubre las nuevas queries de historial y mensajes (`['complaint', id, 'history'|'messages']`).
    - `analytics` refresca la analítica del dashboard.
  - `complaint-type.changed` conserva `[['complaint-types'], ['complaints']]`.
  - `notification.created` invalida `[['notifications'], ['notifications-unread']]`.

### 3. ComplaintDetailPage
- Nuevas queries:
  - `['complaint', id, 'history']` -> `getComplaintHistory(id)` (`GET /complaints/:id/history`), `refetchInterval: 60_000`.
  - `['complaint', id, 'messages']` -> `getComplaintMessages(id)` (`GET /complaints/:id/messages`), `refetchInterval: 60_000`.
- **Historial**: timeline con etiqueta humana por acción (`historyActionLabel`), actor (`fullName` o `Sistema`) y fecha formateada. Estados de carga, error con reintento y vacío.
- **Mensajes del ciudadano**: lista con autor, fecha y cuerpo; vacío `Sin mensajes del ciudadano.`; estados de carga y error.
- **Calificación**: visible solo si `rating != null`; 5 estrellas lucide `Star` (llenas/vacías), `rating / 5`, comentario si existe y fecha `ratedAt`. `role="img"` con `aria-label` "Calificación: N de 5 estrellas".
- Datos extra en la tarjeta base: `resolvedAt` y `reopenedCount` (si > 0).
- Mutaciones de estado, desasignación y respuesta invalidan también `['complaint', id]` para refrescar historial/mensajes.
- `admin/src/types/index.ts`: `ComplaintDetail` agrega `rating`, `ratingComment`, `ratedAt`, `resolvedAt`, `reopenedCount`; se agregaron `ComplaintHistoryItem`, `ComplaintMessageItem`, `ComplaintAnalytics`.

### 4. DashboardPage — Analítica
- Query `['analytics']` con `getComplaintAnalytics()`, `refetchInterval: 60_000`, habilitada solo para ADMIN/SUPPORT (`canManage`).
- KPIs con `StatCard`: promedio de resolución (`—` o `X.X h`), calificación promedio (`X.X / 5 (N)` o `—`) y quejas reabiertas.
- Barras CSS por tipo con ancho proporcional (`barPercent`) y texto accesible nombre + conteo.
- Tabla `porAgente` (nombre, asignadas, resueltas) con primitivas `Table`.
- Mini barras de 14 días con altura proporcional, `role="list"`, y `role="img"` con `aria-label="YYYY-MM-DD: N quejas"` por barra. Grid adaptable: 7 columnas en móvil, 14 desde `sm`. Sin librerías de gráficos.
- Estados de carga y error con reintento.

### 5. ComplaintsPage — fechas y export CSV
- Filtros **Desde**/**Hasta** (`<Input type="date">` con `<label htmlFor>` visibles), visibles solo en modo `all`; reinician la página al cambiar.
- `dateRangeParams(from, to)` en `admin/src/lib/complaints.ts` convierte `YYYY-MM-DD` a ISO con inicio (00:00:00.000) y fin (23:59:59.999) del día local, porque el backend valida `@IsISO8601` y compara `createdAt` con `gte`/`lte`. Valores vacíos o inválidos se omiten.
- Botón **Exportar CSV** (solo `all`): `exportComplaintsCsv(params)` hace `GET /complaints/export` con `responseType: 'blob'` y solo los filtros con valor (`buildExportParams`); descarga como `quejas-YYYYMMDD.csv` vía `URL.createObjectURL` + `a[download]` + `URL.revokeObjectURL`; errores con `toast.error(getErrorMessage(err))`.
- `api/complaints.ts`: `getComplaintHistory`, `getComplaintMessages`, `getComplaintAnalytics`, `exportComplaintsCsv`.

### 6. Helpers puros nuevos
- `admin/src/lib/labels.ts`: `HISTORY_ACTION_LABELS`, `historyActionLabel`.
- `admin/src/lib/complaints.ts`: `dateRangeParams`, `exportFilename`, `EXPORT_FILTER_FIELDS`, `buildExportParams`.
- `admin/src/lib/analytics.ts`: `formatResolutionHours`, `formatAverageRating`, `barPercent`, `shortDateLabel`.

### 7. Tests
- `admin/test/realtime.test.mjs`: mapeo actualizado (6 eventos, analytics, unread).
- `admin/test/notifications.test.mjs`: `getUnreadCount`, query `['notifications-unread']`, invalidación y verificación de que el badge no cuenta la primera página.
- `admin/test/v3-admin.test.mjs`: etiquetas de historial, `dateRangeParams`, `exportFilename`, `buildExportParams`, formatos de analítica, `barPercent`, `shortDateLabel`, y contratos de las páginas nuevas.

## Verificación ejecutada

| Comando | Resultado |
|---|---|
| `npm test` | 118 tests, 118 pass, 0 fail |
| `npx tsc -b --noEmit` | sin errores |
| `npm run lint` | sin advertencias ni errores |
| `npm run build` | build OK (`vite build` en 181ms) |

Sanity check manual contra API local (`http://localhost:4010`) con `admin@quejas.local`:
- `GET /notifications/unread-count` -> `{ data: { count: 0 } }`.
- `GET /complaints/analytics` -> forma esperada (`porTipo`, `porAgente`, `serieUltimos14Dias` de 14 puntos, `promedioResolucionHoras: null`, etc.).
- `GET /complaints/:id/history` -> `[{ action: 'complaint.assign', actor: {...}, details: {...}, createdAt }]`.
- `GET /complaints/:id/messages` -> `[]`.
- `GET /complaints/export?from=...&to=...` -> `200`, `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="quejas-20261231-1004.csv"`.

Playwright en admin dev (`http://localhost:5199`):
- Dashboard 1280 y 360: sección Analítica presente (KPI, por tipo, por agente, 14 barras) sin desbordamiento horizontal (`scrollWidth === innerWidth === 360`).
- Quejas 360: filtros Desde/Hasta y botón Exportar CSV presentes, sin desbordamiento.
- Detalle: secciones Historial y Mensajes del ciudadano presentes; historial muestra "Asignada a un agente" con actor y fecha.

## Consideraciones / notas
- Los query keys del historial y mensajes son los pedidos por el plan (`['complaint', id, 'history'|'messages']`) mientras el detalle existente usa `['complaints', 'detail', id]`; por eso el mapeo realtime invalida ambas familias (`complaints` y `complaint`).
- El botón Exportar CSV solo se muestra en la bandeja general (`/complaints`), no en Mis quejas (SE no tiene permiso de export en backend).
- No se tocaron archivos de backend, app Expo ni documentos no relacionados. No se hizo push.
