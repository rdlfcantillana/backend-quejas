# v4 — Cerrando huecos del admin (operación, gestión, configuración) — Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar la lista de mejoras del admin: prioridad/SLA, orden y filtros, acciones masivas, ficha del ciudadano, notificaciones para soporte + página, plantillas de respuesta, asignación al de menor carga, auditoría global, sesiones/forzar cambio de clave, rango de fechas en dashboard + nuevas métricas, plantillas, settings de la entidad, export usuarios/analítica, mapa (Leaflet), PWA, command palette, error boundary y branding de la entidad.

**Spec base:** ../../specs/2026-12-30-plataforma-quejas-design.md · **Branch:** `rudolfdev` (backend-quejas y complaints-line). Commits y push a `origin rudolfdev`.

## Global Constraints
- Español LATAM; envelope `{success,message,data?,meta?}`; errores `{success:false,message,error:{code,fields?}}`; sin `passwordHash`; sin tokens en logs.
- Roles: ADMIN/SUPPORT/SE/CIUDADANO como hoy. Scoping por rol intacto.
- Tests verdes (backend unit+e2e `quejas_test` con `--runInBand`, admin node --test + tsc/lint/build). Realtime: eventos nuevos dentro de los existentes donde aplique.
- Admin sin librerías de gráficos; el mapa usa Leaflet (única lib nueva). A11y: labels, foco visible, contraste AA, responsive 360–1280, temas claro/oscuro.

## Modelo (migración Prisma nueva)
```prisma
enum Priority { BAJA MEDIA ALTA }   // orden de declaración: BAJA < MEDIA < ALTA

model Complaint {
  priority Priority @default(MEDIA)
  dueAt DateTime?
  duplicateOfId String?
  duplicateOf Complaint? @relation("ComplaintDuplicate", fields: [duplicateOfId], references: [id], onDelete: SetNull)
  duplicates Complaint[] @relation("ComplaintDuplicate")
  @@index([priority]) @@index([dueAt])
}
model ResponseTemplate {
  id String @id @default(uuid())
  title String
  body String @db.Text
  active Boolean @default(true)
  createdById String?; createdBy User? @relation("TemplateAuthor", ...)
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
  @@map("response_templates")
}
model Setting { key String @id value String @db.Text updatedAt DateTime @updatedAt @@map("settings") }
```
- `User`: add `lastLoginAt DateTime?`; relaciones nuevas `responseTemplates`; `ComplaintMessage`/etc. intactas.
- SLA constants backend `complaints.constants.ts`: `SLA_HOURS = { ALTA: 24, MEDIA: 72, BAJA: 168 }`; `computeDueAt(priority, from=new Date())` = from + SLA_HOURS[priority] horas. `dueAt` se setea en create y al cambiar `priority` (recalcular desde `now`). Vencida = `dueAt < now && status != REALIZADO && deletedAt == null`.
- `lastLoginAt` se actualiza en login exitoso (todos los clientes). Expuesto en `UserPublic`.

## API backend nueva/cambiada (`/api/v1`)
| Método | Ruta | Roles | Contrato |
|---|---|---|---|
| PATCH | `/complaints/:id` | ADMIN | `{ description?, typeId?, priority? }` (al menos uno). Valida type activo. Recalcula `dueAt` si cambia priority. Audit `complaint.edit`. Emite `complaint.updated`. Devuelve detalle. |
| POST | `/complaints/:id/duplicate` | ADMIN | `{ duplicateOfId }`. Valida ambas existen/no borradas, distinto id. Setea `duplicateOfId`, `status=REALIZADO`, `resolvedAt=now`. Audit `complaint.duplicate`. Notifica al ciudadano `Tu queja se marcó como duplicada de otra.`. Emite `complaint.updated`. Devuelve detalle. Si ya es duplicada → 409. |
| POST | `/complaints/bulk-assign` | SUPPORT, ADMIN | `{ ids: uuid[1..100], assignedToId }`; valida SE activo; por cada queja no borrada y no REALIZADO asigna + notifica + audit `complaint.assign`; responde `{ updated: number, skipped: number }`; emite `complaint.updated` por cada actualizada. |
| POST | `/complaints/bulk-unassign` | SUPPORT, ADMIN | `{ ids }`; no borradas, asignadas, no REALIZADO → desasigna, por cada una audit + notify previo si existe; `{ updated, skipped }`. |
| POST | `/complaints/bulk-delete` | ADMIN | `{ ids }`; soft delete de existentes no borradas; `{ updated, skipped }`. Audit `complaint.delete` c/u. |
| GET | `/complaints` (filtros nuevos) | SUPPORT, ADMIN | query acepta `priority` (BAJA/MEDIA/ALTA), `unassigned=true` (assignedToId null), `overdue=true`, `createdById` (uuid), y `sort` en allowlist `createdAt|updatedAt|priority|dueAt|status` con `order asc/desc` (default createdAt desc; tiebreaker id). List item gana `priority`, `dueAt`, `rating`, `duplicateOfId?`. Node: para `dueAt` null ordenar null al final no crítico. |
| GET | `/complaints/assigned` | SE | Igual que antes + filtros `priority`, `overdue`, `sort/order`. |
| GET | `/complaints/:id` | roles actuales | Detalle agrega `priority`, `dueAt`, `duplicateOfId`, `duplicateOf: { id, description } \| null`, `messages` sigue aparte. |
| GET | `/complaints/analytics` | ADMIN, SUPPORT | Query `from?`, `to?` (ISO date/datetime; por defecto últimos 14 días hasta hoy? — **no**: si no vienen, rango por defecto = todos los tiempos como hoy para no romper; serie = últimos `days` (default 14, max 31) días aunque haya rango). Respuesta agrega: `porPrioridad: { BAJA, MEDIA, ALTA }`, `vencidas: number`, `sinAsignar: { total, masAntiguas: [{ id, description, priority, dueAt, createdAt }] (máx 5, orden createdAt asc) }`, `topCiudadanos: [{ id, name, lastname, count }] (máx 5)`. `porAgente` agrega `vencidas` por agente. Con `from`/`to` filtra por `createdAt` en rango; `promedioResolucionHoras` y `promedioCalificacion` dentro del rango (resueltas/calificadas con `createdAt` en rango o `resolvedAt` en rango: usar `createdAt` para simplificar y documentar). |
| GET | `/complaints/analytics/export` | ADMIN, SUPPORT | CSV `analitica-YYYYMMDD.csv` con BOM: secciones KPI (clave,valor), `Por tipo`, `Por agente`, `Por prioridad`. Mismos filtros `from`/`to`. |
| GET | `/complaints/export` | ADMIN, SUPPORT | CSV gana columnas `prioridad,vencida` (sí/no) además de las actuales; acepta los filtros nuevos. |
| GET | `/response-templates` | ADMIN, SUPPORT, SE | Activas por defecto (`?includeInactive=true` solo ADMIN ve todas); orden `title asc`. `{ id, title, body, active }`. |
| POST | `/response-templates` | ADMIN | `{ title 2..80, body 1..2000 }`; 201; devuelve item. |
| PATCH | `/response-templates/:id` | ADMIN | `{ title?, body?, active? }`. |
| DELETE | `/response-templates/:id` | ADMIN | borrado real; 200 `{ message }`. |
| GET | `/audit` | ADMIN | Query `page, limit, actorId?, action?` (coincidencia exacta o prefijo con `*` final), `entityType?`, `from?, to?`; orden `createdAt desc`; items `{ id, action, entityType, entityId, actor: { id, name, lastname } \| null, details, createdAt }` + meta. |
| GET | `/users/:id/complaints` | ADMIN, SUPPORT | quejas del ciudadano (createdById) paginadas, shape list item. (Opcional si `/complaints?createdById` ya lo cubre; implementar ambos barato.) |
| POST | `/users/:id/revoke-sessions` | ADMIN | borra refresh tokens del usuario; 200 `{ message: 'Sesiones cerradas' }`. No puede con uno mismo? permitido. |
| POST | `/users/:id/force-password-change` | ADMIN | `mustChangePassword=true` + revoca refresh tokens; 200. No permitido sobre uno mismo (400). |
| GET | `/settings` | auth (cualquier rol) | `{ orgName: string, supportEmail: string }` con defaults `orgName='Línea de Quejas'`, `supportEmail=''`. Claves BD `org.name`, `org.supportEmail`. |
| PATCH | `/settings` | ADMIN | `{ orgName? (2..80), supportEmail? (email o '') }`; audit `settings.update`; devuelve settings. |
| GET | `/users/export` | ADMIN | CSV `usuarios-YYYYMMDD.csv` BOM: `id,nombre,apellido,ci,email,rol,activo,eliminado,ultimo_acceso,creado`; filtros de `/users`. |
| GET | `/notifications` (cambio) | auth | Query `unread=true` filtra no leídas. Item gana `complaintId`. |
| — | Notificaciones a soporte | — | Al crear queja (`create`): crear notificación para cada usuario activo SUPPORT y ADMIN (excepto? para todos los de esos roles; mensaje `Nueva queja recibida: <tipo>.`) y emitir `notification.created` a cada uno. |
| — | Email | — | Asunto del código de reset antepone `[{org.name}] ` (SettingsService lectura; fallback sin prefijo si vacío). |

## Admin
Rutas nuevas: `/notifications` (todos), `/users/:id`? → no: link a `/complaints?createdById=<id>`; `/response-templates` (ADMIN), `/audit` (ADMIN), `/settings` (ADMIN), `/map` (ADMIN, SUPPORT). Nav config por rol actualizada.

1. **Bandeja** (`ComplaintsPage`): cabeceras ordenables (creada, actualizada, prioridad, vencimiento) con aria-sort; filtros nuevos: chips "Sin asignar" y "Vencidas" (toggles junto a estados), select Prioridad, chip ciudadano cuando `createdById` en URL con botón quitar; checkbox por fila/card + "Seleccionar todas de la página"; barra de acciones masivas (Asignar… -> modal con agentes; Desasignar; Eliminar con confirmación) mostrando resultado `X actualizadas · Y omitidas`; badges de prioridad (Alta=rojo/Media=ámbar/Baja=neutro) y badge "Vencida" cuando dueAt vencido y no realizado; columna "Vence" (fecha o "—"); nombre del ciudadano clicable -> `/complaints?createdById=`; "Exportar CSV" mantiene filtros nuevos. `UpdatedAgo` junto al título ("Actualizado hace X" usando `dataUpdatedAt`).
2. **Detalle** (`ComplaintDetailPage`): badges prioridad + SLA ("Vencida hace 3 h" / "Vence en 2 días" / "Sin vencimiento"); selector de prioridad (ADMIN/SUPPORT) con PATCH; botón ADMIN "Editar queja" modal (descripción, tipo, prioridad); botón ADMIN "Marcar como duplicada" (modal con buscador: input q → GET /complaints?q=&limit=8 → seleccionar target) y si `duplicateOf` mostrar enlace a la queja original; bloque "Plantillas" en el formulario de respuesta (Select con títulos; al elegir, llena el textarea; botón "Insertar" que reemplaza/append); botón "Asignar al de menor carga" (usa `/users/se/workload`: elige SE con menor `PENDIENTE+EN_PROCESO`; disabled si ya asignada a ese); `UpdatedAgo`.
3. **Dashboard**: selector de rango (7/30/90 días + "Todo") que pasa `from/to` a `/complaints/analytics`; nuevas tarjetas: Vencidas, Prioridad alta; bloque "Sin asignar más antiguas" (lista con enlaces al detalle + chip Vencida); bloque "Top ciudadanos"; tabla por agente con columna Vencidas; barra por prioridad; botón "Exportar analítica CSV".
4. **Usuarios**: columna "Último acceso" (`lastLoginAt` o "—"); acciones nuevas por fila: "Ver quejas" (→ `/complaints?createdById=<id>`), "Forzar cambio de contraseña" (confirmación; toast), "Cerrar sesiones" (confirmación; toast); "Exportar usuarios CSV".
5. **Notificaciones** (`/notifications`): lista paginada propia con filtro "Todas / No leídas", marca leída al clic + navega al detalle si hay complaintId, "Marcar todas"; campana: ítems clicables (marca leída + navega si complaintId) + enlace "Ver todas" al pie.
6. **Plantillas de respuesta** (`/response-templates`, ADMIN): tabla título + extracto cuerpo + activa; modales crear/editar (título, textarea cuerpo con contador, activo switch); eliminar con confirmación.
7. **Auditoría** (`/audit`, ADMIN): filtros (acción texto con soporte `prefijo*`, tipo de entidad select, actor select — combo con búsqueda por GET /users?q= — , desde/hasta), tabla paginada: fecha/hora, actor, acción (etiquetada con el mismo mapa de labels del historial), entidad (tipo + id corto), detalle (resumen JSON en `<code>` truncado o "—").
8. **Ajustes** (`/settings`, ADMIN): `orgName` (input, requerido 2..80), `supportEmail` (email opcional); guardar; toast. Branding: Sidebar/Login muestran `orgName` de settings (default 'Línea de Quejas') con fallback si falla la query.
9. **Mapa** (`/map`, ADMIN/SUPPORT): nueva dep `leaflet` + `react-leaflet` (importar `leaflet/dist/leaflet.css`). Fuente: quejas con `locationLat/locationLon` no nulos (paginar GET /complaints?limit=100 hasta 500 o usar los filtros `status`/`priority`/`typeId`/`q` de la página). `MapContainer` con tiles OSM (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`, attribution OSM), `CircleMarker`/`Marker` coloreado por estado (pendiente=ámbar, en proceso=info, realizado=éxito; vencidas con borde rojo), popup con descripción truncada, tipo, estado y `Link` al detalle; contador de quejas mapeadas y aviso si 0 con coordenadas (empty state con texto claro: "No hay quejas con ubicación en este filtro"); leyenda en color+texto; contenedor con altura fija (no overflow). Backend CSP: en `backend/src/common/security/csp.ts` añadir `img-src https:` para los tiles. `vite.config.ts` no requiere cambio.
10. **PWA**: `admin/public/manifest.webmanifest` (name Línea de Quejas, short_name Quejas, start_url /dashboard, display standalone, theme_color del token primario, icons 192/512 png simples — usar favicon existente o png generado), `admin/public/sw.js` (cache estático stale-while-revalidate, network-first con bypass total para `/api/` y `/socket.io/`), registro en `main.tsx` en `load` (solo producción y si `'serviceWorker' in navigator`), `index.html` con `<link rel="manifest">` + `<meta name="theme-color">`.
11. **Command palette** (⌘K/Ctrl+K): componente `CommandPalette` montado en `MainLayout` (con `useNavigate`): input con debounce 200ms; acciones: páginas de navegación del rol; para ADMIN/SUPPORT: búsqueda de quejas `GET /complaints?q=&limit=5` + para ADMIN usuarios `GET /users?q=&limit=5`; flechas + Enter + Esc; focus trap; aria combobox/listbox. Botón en Header con hint "⌘K" (visible sm+).
12. **Error boundary** global: clase `ErrorBoundary` envolviendo `<Routes>` (o MainLayout) con fallback (título "Algo salió mal", botón "Recargar") y texto sin stack en prod.
13. **Detalles**: `ErrorState` en todas las queries nuevas; `UpdatedAgo`; estados vacíos específicos.

## Tests y verificación
- Backend: unit (bulk assign/unassign/delete, PATCH edit, duplicate, priority/dueAt compute, overdue filter, sort allowlist, createdById, unassigned, analytics range+new fields, export nuevos, templates CRUD, audit list, users complaints/revoke/force/settings/export, notifications unread filter + notificar a soporte al crear, email subject prefijo) y e2e de los endpoints/flujos (ADMIN bulk, duplicate, templates, audit, settings; SE scoping sigue).
- Admin: node --test de helpers puros (labels de prioridad/SLA, dueAt/vencida, bulk result, org name fallback, csv filenames, audit labels, menor carga selector puro), tests de contrato (strings/rutas/atributos aria); 118+ verdes; `tsc -b --noEmit`, `lint`, `build`. `impeccable detect` en dist build (sin hallazgos nuevos injustificados).
- Playwright final (controlador): flujos de bandeja con orden/filtros/chips, selección múltiple + asignación masiva, editar queja + prioridad + SLA, duplicar, plantillas en respuesta, asignar al de menor carga, notificaciones página + campana (soporte recibe "Nueva queja recibida"), perfil de ciudadano linkeado, usuarios (último acceso, forzar cambio, cerrar sesiones, exportar), plantillas CRUD, auditoría, ajustes (org name en sidebar), mapa con marcadores, PWA manifest/sw servidos, command palette ⌘K, error boundary (no romper), responsive 360/1280 y dark.
- Docs: spec §16 v4 + este plan + reportes y ledgers; commit y push `rudolfdev`. No tocar `main`.
