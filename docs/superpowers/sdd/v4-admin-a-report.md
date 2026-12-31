# v4 Admin — Reporte de tareas 1–8, 12 y 13

## Alcance implementado

Se implementaron los ítems 1–8, 12 y 13 del plan `docs/superpowers/plans/2026-12-31-v4-admin-completo.md`. No se tocó mapa/Leaflet (9), PWA (10) ni command palette (11), ni configuración del backend.

### 1. Bandeja de quejas (`ComplaintsPage`)
- Cabeceras ordenables (`creada`, `actualizada`, `prioridad`, `vencimiento`) con `aria-sort` y parámetros `sort`/`order`.
- Filtros nuevos: chips "Sin asignar" y "Vencidas", select de prioridad, chip de ciudadano para `createdById` en URL con botón para quitar el parámetro.
- Selección múltiple por fila/tarjeta y "Seleccionar todas de la página"; barra de acciones masivas:
  - Asignar… con `BulkAssignModal` usando `/users/se/workload`.
  - Desasignar y Eliminar (confirmación) llamando a `bulk-assign`, `bulk-unassign`, `bulk-delete`.
  - Toast de resultado con formato `X actualizadas · Y omitidas`, limpieza de selección e invalidación de queries.
- Badges de prioridad (Alta rojo / Media ámbar / Baja neutro) y badge "Vencida" cuando aplica; columna "Vence"; nombre del ciudadano enlazado a `/complaints?createdById=<id>`.
- Exportación CSV conserva los filtros nuevos. `UpdatedAgo` junto al contador/acciones.

### 2. Detalle de queja (`ComplaintDetailPage`)
- Badges de prioridad y SLA (`Vencida hace X`, `Vence en X`, `Sin fecha`).
- Selector de prioridad para ADMIN/SUPPORT vía `PATCH /complaints/:id { priority }` con manejo de error.
- ADMIN: modal "Editar queja" (descripción, tipo activo, prioridad) y modal "Marcar como duplicada" con búsqueda debounced (`GET /complaints?q=&limit=8`).
- Enlace "Duplicada de: <descripción>" cuando `duplicateOf` existe.
- Selector de plantillas en el formulario de respuesta (`GET /response-templates`) con botón "Insertar" que rellena/anexa el texto.
- Botón "Asignar al de menor carga" usando `/users/se/workload` y helper puro `pickLeastLoadedAgent`; deshabilitado si ya está asignada a ese agente o la queja está `REALIZADO`.
- `UpdatedAgo` y estados de carga/error/vacío en las queries nuevas.

### 3. Dashboard (`DashboardPage`)
- Selector de rango 7/30/90/Todo conectado a `GET /complaints/analytics` con `from`/`to` (Todo sin parámetros).
- KPI nuevas: Vencidas y Prioridad alta (`porPrioridad.ALTA`).
- Bloque "Sin asignar más antiguas" con enlaces al detalle, prioridad y chip Vencida.
- Bloque "Top ciudadanos" enlazado a `/complaints?createdById=<id>`.
- Tabla por agente con columna Vencidas; barras por prioridad; botón "Exportar analítica CSV" con descarga autenticada de blob y nombre `analitica-YYYYMMDD.csv`.

### 4. Usuarios (`UsersPage`)
- Columna "Último acceso" (`formatDateTime(lastLoginAt)` o "—").
- Acciones nuevas: "Ver quejas" (`/complaints?createdById=<id>`), "Forzar cambio de contraseña" (confirmación, deshabilitado para uno mismo), "Cerrar sesiones" (confirmación).
- Botón "Exportar usuarios CSV" con blob autenticado y nombre `usuarios-YYYYMMDD.csv`.

### 5. Notificaciones (`/notifications`)
- Página propia para todos los roles: paginada, tabs Todas / No leídas (`unread=true`), clic marca leída y navega a `/complaints/:complaintId`, "Marcar todas como leídas", estados vacío/error/carga.
- `NotificationBell`: clic marca leída y navega si existe `complaintId`; enlace "Ver todas" al pie.
- `NotificationItem` incluye `complaintId`; API de notificaciones acepta `unread`.

### 6. Plantillas de respuesta (`/response-templates`, ADMIN)
- Page con tabla responsive (título, extracto, badge activo/inactivo, editar/eliminar), estado vacío con CTA.
- Modal crear/editar con validación (título 2..80, cuerpo 1..2000 con contador, toggle activo) y eliminación con confirmación.
- Módulo API `src/api/responseTemplates.ts`.

### 7. Auditoría (`/audit`, ADMIN)
- Filtros: acción con soporte `prefijo*`, tipo de entidad conocido, búsqueda de actor (`GET /users?q=`) + selector, rango desde/hasta.
- Tabla paginada con fecha/hora, actor o "Sistema", acción con etiquetas en español compartidas del historial (`historyActionLabel`), entidad + id corto, resumen JSON truncado en `<code>` o "—".
- Estados de carga/error/vacío; page + ruta + nav + título.

### 8. Ajustes y branding (`/settings`, ADMIN)
- Formulario `orgName` (2..80) y `supportEmail` (opcional email) con carga vía `GET /settings`, guardado vía `PATCH /settings`, validación cliente y toast.
- Hook `useOrgName` (`queryKey: ['settings']`) con fallback `Línea de Quejas`; aplicado en Sidebar, LoginPage y título del documento en MainLayout.

### 12. Error boundary global
- `ErrorBoundary` de clase envolviendo `<Routes>` en `App.tsx`; fallback "Algo salió mal", texto y botón "Recargar" que llama a `window.location.reload()`; sin stack en la interfaz.

### 13. Estados y accesibilidad
- `UpdatedAgo` reutilizable basado en `formatUpdatedAgo`.
- `ErrorState`/`EmptyState`/`LoadingState` en páginas y queries nuevas.
- Labels, `aria-label`, `aria-sort`, `aria-pressed`, `aria-live`, focus visible y targets táctiles en controles nuevos.

## Archivos nuevos / modificados principales

- Nuevos: `admin/src/api/{audit,responseTemplates,settings}.ts`, `admin/src/components/complaints/{BulkAssignModal,EditComplaintModal,DuplicateComplaintModal}.tsx`, `admin/src/components/shared/{ErrorBoundary,UpdatedAgo}.tsx`, `admin/src/components/templates/TemplateFormModal.tsx`, `admin/src/hooks/useOrgName.ts`, `admin/src/lib/{audit,download,settings,templates}.ts`, `admin/src/pages/{audit,notifications,settings,templates}/*`, `admin/test/v4-admin.test.mjs`.
- Modificados: `admin/src/types/index.ts`, `admin/src/lib/{analytics,complaints,date,labels}.ts`, `admin/src/api/{client,complaints,notifications,users}.ts`, `admin/src/components/layout/{MainLayout,NotificationBell,Sidebar,nav-config}.tsx/ts`, `admin/src/pages/{complaints/ComplaintsPage,complaints/ComplaintDetailPage,dashboard/DashboardPage,login/LoginPage,users/UsersPage}.tsx`, `admin/src/App.tsx`.

## Verificación ejecutada

- `npm test` (admin): **143 tests, 143 pass, 0 fail** (118 existentes + 25 nuevos).
- `npx tsc -b --noEmit`: **OK**.
- `npm run lint` (`oxlint --deny-warnings`): **OK**.
- `npm run build`: **OK** (vite build exitoso).
- Playwright MCP contra `http://localhost:5199` con backend `:4010`:
  - Login ADMIN y navegación por todas las páginas nuevas.
  - Bandeja: `aria-sort` cambia, filtro prioridad, chip ciudadano y limpieza de URL, asignación masiva (toast `1 actualizadas · 0 omitidas`), desasignación masiva, confirmación de eliminación.
  - Detalle: cambio de prioridad y regreso a ALTA, edición guardada, búsqueda de duplicado con resultados, inserción de plantilla en respuesta, asignación al de menor carga y estado deshabilitado posterior.
  - Dashboard: cambio de rango 30 días dispara `GET /complaints/analytics?from=...&to=...`; descarga de `analitica-20261231.csv`.
  - Usuarios: "Último acceso", acción forzar cambio deshabilitada para uno mismo, "Ver quejas" con `createdById`, descarga de `usuarios-20261231.csv`.
  - Notificaciones: tab No leídas, clic marca leída y navega al detalle.
  - Plantillas: crear, editar y eliminar vía UI con toasts.
  - Auditoría: filtro `complaint.*`, filtro `entityType=Complaint`, búsqueda de actor `q=Agente` y selección con `actorId`.
  - Ajustes: guardar `orgName` actualiza el sidebar y luego se revirtió a "Línea de Quejas".
  - Roles: SUPPORT y SE en contextos aislados verificaron nav por rol, página de notificaciones y detalle (SE ve plantillas activas).
  - Overflow horizontal verificado en 360 y 1280: `doc=0`, `main=0` en todas las páginas capturadas.

## Capturas

Directorio: `docs/superpowers/sdd/screenshots/v4/` (ignorado por git según `docs/superpowers/sdd/.gitignore`).

- `complaints-desktop.png`, `complaints-360.png`, `complaints-filters-360.png`
- `detail-desktop.png`, `detail-templates-desktop.png`, `detail-history-desktop.png`, `detail-360.png`, `detail-templates-360.png`, `detail-history-360.png`
- `dashboard-analytics-desktop.png`, `dashboard-analytics-360.png`
- `notifications-desktop.png`, `notifications-360.png`
- `templates-desktop.png`, `templates-360.png`
- `audit-desktop.png`, `audit-360.png`
- `settings-desktop.png`, `settings-360.png`

## Concerns / notas

1. **Prioridad para SUPPORT**: el ítem 2 pide selector de prioridad ADMIN/SUPPORT, pero el backend implementado expone `PATCH /complaints/:id` solo para `ADMIN` (`@Roles('ADMIN')`). Se dejó el selector visible para SUPPORT siguiendo la instrucción; un SUPPORT recibirá 403 con el mensaje de permiso en la UI. Si se desea que SUPPORT pueda cambiar prioridad, falta ampliar el rol en backend (sin tocar backend en esta tarea).
2. **Branding en LoginPage**: `GET /settings` requiere autenticación en backend; en la pantalla de login la query se ejecuta con `silentError` + `skipAuthRefresh` y cae al fallback "Línea de Quejas". El nombre configurado sí se refleja en Sidebar y título tras iniciar sesión. Para mostrar el nombre configurado antes de autenticar haría falta un endpoint público de settings o ajustar roles en backend.
3. **Datos de seed modificados durante la verificación Playwright**: se crearon 2 plantillas de respuesta ("Acuse de recibido", "Cierre por duplicado"), una queja adicional de ciudadano, se cambió prioridad/asignación de quejas de seed (una quedó ALTA, una asignada a Agente SE), se marcó leída una notificación y se actualizaron `lastLoginAt` de las cuentas usadas. Se creó y eliminó una plantilla E2E; `orgName` quedó restaurado a "Línea de Quejas".
4. `docs/superpowers/sdd/screenshots/v4/` está ignorado por git, por lo que las capturas existen en disco pero no se incluyeron en el commit.
