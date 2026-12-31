# Plataforma de Quejas Ciudadanas — diseño

Fecha: 2026-12-30
Estado: propuesto para aprobación

## 1. Intención

Sistema de quejas ciudadanas con tres piezas: API (NestJS + Prisma + MySQL), app móvil Expo (ciudadanos) y panel web administrativo (admin, soporte, agentes SE).

Hoy existen dos repos con calidad muy dispar:

- `backend-quejas`: Express + Mongoose sin capas, JWT que no revoca, contraseñas (hashes) devueltas en respuestas, roles mal evaluados (`['support' || 'admin']`), sockets sin auth, endpoints que cuelgan, frontend React huérfano y roto. Contrato inconsistente entre endpoints (`type` plano vs `type_id.name` populado).
- `complaints-line`: Expo SDK 51 con 11 llamadas a API repartidas en dos módulos axios, token con doble `Bearer` en la mitad de las llamadas, `logout` que falla, persistencia de rutas que rompe el arranque, sin validaciones ni estados de carga/error, logs que imprimen el token, `.env` versionado, GPS disparado con el modal cerrado.
- No existe panel administrativo. Los roles admin/support/se solo cobran vida vía API.

El proyecto `veterinaria` (Vetia) es la referencia de ingeniería y de diseño de este repo: NestJS 11 + Prisma 7 (adapter MariaDB) + MySQL; frontend Vite 8 + React 19 + Tailwind 4 + React Router 7 + React Query 5 + zustand + zod + react-hook-form + sonner + lucide. Se copian sus convenciones, no su dominio.

## 2. Alcance

| Entrega | Dónde | Qué |
|---|---|---|
| API nueva | `backend-quejas/backend` (NestJS) | Reescritura completa del backend con los patrones de Vetia: auth con refresh token + reset por código, guards, DTOs, envelope de respuesta, filtro de excepciones, paginación, throttler, helmet, pino, Swagger en dev, tests y e2e. |
| Frontend administravo | `backend-quejas/admin` (SPA) | Login, dashboard, quejas (admin/soporte/SE), usuarios/empleados (admin), tipos de queja (admin), perfil/contraseña. |
| App Expo | `complaints-line/complaints-line` | Arreglo de contrato API y bugs críticos, estados de carga/error/vacío, validaciones, sesión y rutas, UX pulida. Sin features nuevas. |
| Migración | `backend-quejas/backend/scripts/migrate-mongo.ts` | Script idempotente Mongo → MySQL (usuarios, quejas, tipos, respuestas, notificaciones). Bloqueante para el corte a producción (decisión del usuario: se migran los datos reales, sin rutas viejas de compatibilidad). |
| Docs/ops | `backend-quejas/docker-compose.yml`, `.env.example`, `README.md` | MySQL 8 local (puerto 13308), mailpit opcional, comandos de arranque, credenciales semilla. |

## 3. No-objetivos

- No CMS ni sitio público. El admin no tiene landing.
- No reescritura del frontend React huérfano: se borra (solo está en `backend-quejas`).
- No multi-tenant. No facturación. No planes.
- No notificaciones push en la app móvil (se deja la API de notificaciones en backend; UI de campana queda fuera de v1).
- ~~No Socket.IO en v1~~ → **Adenda 2026-12-31 (v2): realtime por WebSocket obligatorio.** Ver §15. El socket legacy de Express se eliminó; se implementa un gateway Socket.IO nuevo en NestJS.
- No roles multi-rol: un usuario, un rol. `UserRole` desaparece.
- No iOS build de la app. Se verifica web/Android config.

## 4. Restricciones y decisiones tomadas por el usuario

- Backend se reescribe en NestJS + Prisma + MySQL (elección del usuario).
- Frontend admin cubre admin + soporte + SE completo, mismo stack de Vetia (elección del usuario).
- App Expo: arreglar todo lo roto + UX; sin features nuevas (elección del usuario).
- AGENTS.md global: SPA Vite + React; prohibido Next.js. Identidad visual propia, no genérica. WCAG 2.2 AA, responsive 360/768/1280, temas claro y oscuro, `prefers-reduced-motion`, estados vacío/carga/error.
- Español de LATAM en copy y mensajes de error.
- API desplegada en Railway (`https://backend-quejas-production.up.railway.app`) — el base path nuevo es `/api/v1`.

## 5. Modelo de datos (MySQL, Prisma 7, adapter MariaDB)

Convenciones Vetia: modelos PascalCase singular, `@@map("snake_plural")`, campos camelCase sin `@map`, ids `String @id @default(uuid())`, `createdAt`/`updatedAt` automáticos, `@@index` en claves foráneas consultadas, `///` como comentario de documento.

```prisma
enum Role { ADMIN SUPPORT SE CIUDADANO }
enum ComplaintStatus { PENDIENTE EN_PROCESO REALIZADO }

model User {
  id            String    @id @default(uuid())
  name          String
  lastname      String
  ci            String    @unique
  email         String    @unique
  passwordHash  String
  role          Role      @default(CIUDADANO)
  isActive      Boolean   @default(true)
  failedLoginAttempts Int  @default(0)
  lockedUntil   DateTime?
  mustChangePassword Boolean @default(false)
  deletedAt     DateTime?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  complaintsCreated Complaint[] @relation("ComplaintCreatedBy")
  complaintsAssigned Complaint[] @relation("ComplaintAssignedTo")
  responses      ComplaintResponse[]
  refreshTokens  RefreshToken[]
  passwordResets PasswordReset[]
  notifications  Notification[]
  /// Reseñas...
}

model RefreshToken { id String @id @default(uuid()) userId String user User @relation(...) tokenHash String @unique expiresAt DateTime createdAt DateTime @default(now()) @@index([userId]) @@map("refresh_tokens") }
model PasswordReset { id, userId, codeHash, codeExpiresAt, codeAttempts Int @default(0), tokenHash?, tokenExpiresAt?, consumedAt DateTime?, requestedIp String?, createdAt; @@index([userId]); @@map("password_resets") }
model ComplaintType { id, name @unique, active Boolean @default(true), createdAt, updatedAt; complaints Complaint[]; @@map("complaint_types") }
model Complaint {
  id String @id @default(uuid())
  description String @db.Text
  typeId String; type ComplaintType @relation(...)
  status ComplaintStatus @default(PENDIENTE)
  createdById String; createdBy User @relation("ComplaintCreatedBy", ...)
  assignedToId String?; assignedTo User? @relation("ComplaintAssignedTo", ...)
  locationLat Float?; locationLon Float?
  createdAt; updatedAt; deletedAt DateTime?
  responses ComplaintResponse[]
  notifications Notification[]
  @@index([status]) @@index([assignedToId]) @@index([createdById]) @@index([typeId]) @@map("complaints")
}
model ComplaintResponse { id, complaintId, complaint, response String @db.Text, createdById, createdBy User, createdAt; @@index([complaintId]) @@map("complaint_responses") }
model Notification { id, userId, user, complaintId?, complaint?, message, read Boolean @default(false), createdAt; @@index([userId, read]) @@map("notifications") }
model AuditLog { id, actorId?, action String, entityType String, entityId String?, details Json?, createdAt; @@index([createdAt]) @@map("audit_logs") }
```

Notas:
- `ci` se guarda como String normalizado (trim, sin puntos). En migración desde Mongo se hace `String(ci)`.
- Roles como enum Prisma en vez de tablas `Role`/`UserRole` (se elimina la duplicación y el bug de roles duplicados).
- `status` como enum; los estados semilla (`pendiente`, `en proceso`, `realizado`) mueren.
- `locationLat`/`locationLon` planos (no hay consultas geoespaciales; se elimina el índice 2dsphere roto).
- Sin `Session`: la sesión es el access token corto + refresh token hasheado (sha256) con rotación.

## 6. API

### 6.1 Convenciones

- Prefijo global `api/v1`. Swagger en `/api/docs` solo fuera de producción.
- Envelope de éxito (`TransformInterceptor`): `{ success: true, message, data?, meta? }`.
- Error (`AllExceptionsFilter`): `{ success: false, message, error: { code, timestamp, requestId, details?, fields?: [{field,message,code}] } }`.
- Paginación: query `page` (1+), `limit` (1..100, default 20), `sort`, `order`; respuesta `{ data, meta: { page, limit, total, totalPages } }`.
- Validación global `ValidationPipe` (whitelist, forbidNonWhitelisted, transform) con mensajes en español y `fields[]`.
- `Cache-Control: no-store` en `/api/*`. Throttler global 60/min por IP; límites estrictos en auth.
- CORS: `FRONTEND_URL` (coma-separado para varios orígenes); `credentials: true` por la cookie de refresh.
- Todos los endpoints exigen `Authorization: Bearer <accessToken>` salvo los marcados `@Public()`.

### 6.2 Auth (`/api/v1/auth`) — copia del patrón Vetia (simplificado, sin clínicas ni permisos)

| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| POST | `/auth/login` | público, 10/min | Body `{ identifier, password, client? }`; `identifier` = email o CI; `client` = `'admin'` (default) o `'app'`. `admin` rechaza rol `CIUDADANO` (403 "Solo personal autorizado"); `app` rechaza roles distintos de `CIUDADANO` (403 "Esta app es solo para ciudadanos"). Rechaza usuarios `deletedAt`, `isActive=false`. Lockout 5 intentos / 15 min. Devuelve `{ accessToken, refreshToken, user: { id, name, lastname, ci, email, role, mustChangePassword } }` y setea cookie HttpOnly `ql_rt` (web). |
| POST | `/auth/register` | público, 5/min | Body `{ name, lastname, ci, email, password }`. Crea solo `CIUDADANO`. Password policy: 8+, mayúscula, minúscula, dígito, símbolo. Si `ci` o `email` pertenecen a una cuenta soft-deleted responde 409 con mensaje "Esta cuenta está desactivada; contacta al administrador". |
| — | Regla `mustChangePassword` | — | Mientras `mustChangePassword=true`, todo endpoint autenticado salvo `GET /auth/me`, `PATCH /auth/change-password` y `POST /auth/logout` responde 403 `PASSWORD_CHANGE_REQUIRED`. |
| POST | `/auth/refresh` | público (cookie o body `{ refreshToken }`) | Rota refresh (un solo uso), devuelve `{ accessToken, refreshToken, user }`. |
| POST | `/auth/logout` | auth | Revoca el refresh token del request (cookie o body). |
| GET | `/auth/me` | auth | Perfil + rol. |
| PATCH | `/auth/me` | auth | `{ name, lastname, email }` (no toca password). |
| PATCH | `/auth/change-password` | auth | `{ currentPassword, newPassword }`; revoca refresh tokens y devuelve sesión nueva `{ accessToken, refreshToken, user }` (cookie `ql_rt` seteada para web). |
| POST | `/auth/forgot-password` | público, 3/15 min | `{ email }`. Siempre 200 (anti-enumeración), mismo mensaje. |
| POST | `/auth/verify-reset-code` | público, 10/15 min | `{ email, code }` → `{ resetToken }`. Código 6 dígitos, 10 min, 5 intentos. |
| POST | `/auth/reset-password` | público, 10/15 min | `{ token, newPassword }`. |

Access token JWT 15 min con `{ sub, role }`. Refresh token UUID opaco; BD guarda sha256; 7 días; rotación atómica (delete por id + expiresAt en la misma transacción). El panel web usa la cookie `ql_rt` (httpOnly, sameSite lax, secure en producción, path `/api/v1/auth`). La app móvil guarda `refreshToken` en AsyncStorage y lo envía en el body de `/auth/refresh`.

Reset de contraseña por código de 6 dígitos enviado por email (SMTP con nodemailer; en dev se usa mailpit). El flujo Pug antiguo (`/reset-password/:token` HTML) se elimina; no existía UI en la app que lo usara.

### 6.3 Usuarios y empleados (`/api/v1/users`)

| Método | Ruta | Rol | Notas |
|---|---|---|---|
| GET | `/users` | ADMIN | Filtros `q` (name/lastname/email/ci), `role`, `isActive`, `deleted` (`true` → solo soft-deleted; ausente → excluye soft-deleted); paginado. |
| GET | `/users/:id` | ADMIN | |
| POST | `/users` | ADMIN | Crea empleado con rol `ADMIN`, `SUPPORT` o `SE` y contraseña inicial elegida por el admin (cumple policy). Fuerza `mustChangePassword=true`. |
| PATCH | `/users/:id` | ADMIN | `{ name?, lastname?, email?, role?, isActive? }`; no puede cambiarse el rol a sí mismo; no puede desactivarse a sí mismo. |
| DELETE | `/users/:id` | ADMIN | Soft delete (`deletedAt`); no puede eliminarse a sí mismo; revoca refresh tokens. |
| POST | `/users/:id/restore` | ADMIN | Restaura una cuenta soft-deleted: `deletedAt=null`, `isActive=true`, limpia lockout y contador de intentos. |
| GET | `/users/se/workload` | SUPPORT, ADMIN | Agentes SE activos: `[{ id, name, lastname, email, counts: { PENDIENTE, EN_PROCESO, REALIZADO }, total }]`. |

Reglas:
- **SE con quejas abiertas**: desactivar, cambiar de rol o eliminar a un SE con quejas no-`REALIZADO` asignadas responde 409 `USER_HAS_OPEN_COMPLAINTS` con `details: { count }`. Admin debe reasignarlas primero.
- **Cuenta soft-deleted**: `email` y `ci` siguen reservados. Registro o creación con esos datos responde 409 (ver `/auth/register`). El admin restaura con `POST /users/:id/restore`.
- No hay reset de contraseña iniciado por admin en v1 (el flujo es `forgot-password` del propio usuario).

Ninguna respuesta incluye `passwordHash` (`sanitizeResponse` del interceptor además de `select` explícito en servicio).

### 6.4 Quejas (`/api/v1/complaints`)

| Método | Ruta | Rol | Notas |
|---|---|---|---|
| POST | `/complaints` | CIUDADANO | `{ description (10..2000), typeId, locationLat?, locationLon? }`. Valida que `typeId` exista y esté activo. Estado inicial `PENDIENTE`. Crea notificación? No en creación (el ciudadano ya lo sabe). |
| GET | `/complaints/mine` | CIUDADANO | Quejas propias con `type { id, name }` y `status`; orden createdAt desc; paginado. |
| GET | `/complaints/mine/responses` | CIUDADANO | Respuestas a quejas propias con `complaint.id/description/type/status`, `response`, `createdBy { name, lastname }`; paginado. |
| GET | `/complaints/types` | auth | Tipos activos `{ id, name }` (todos los roles). |
| GET | `/complaints` | SUPPORT, ADMIN | Todas las quejas; filtros `status`, `typeId`, `assignedToId`, `q` (description), `from`, `to`; incluye `type`, `createdBy`, `assignedTo`; paginado. |
| GET | `/complaints/assigned` | SE | Quejas asignadas al SE autenticado; filtros `status`, `q`; incluye `type` y `createdBy`; paginado. |
| GET | `/complaints/stats` | SUPPORT, ADMIN, SE | `{ total, porEstado: { PENDIENTE, EN_PROCESO, REALIZADO }, sinAsignar, ultimas7Dias }`. Para SE se cuentan solo las suyas. |
| GET | `/complaints/:id` | ADMIN, SUPPORT, dueño CIUDADANO, SE asignado | Detalle con `type`, `createdBy`, `assignedTo`, `responses[]`. Un ciudadano solo ve las suyas (404 si no es suya). |
| PATCH | `/complaints/:id/assign` | SUPPORT, ADMIN | `{ assignedToId }`; valida que el destino sea `SE` activo. Notifica al SE. |
| PATCH | `/complaints/:id/unassign` | SUPPORT, ADMIN | Solo si estado `PENDIENTE` o `EN_PROCESO`. |
| PATCH | `/complaints/:id/status` | SE asignado | `{ status }`. Reglas: `PENDIENTE → EN_PROCESO`, `EN_PROCESO → REALIZADO`. Notifica al ciudadano. |
| POST | `/complaints/:id/responses` | SE asignado | `{ response (1..2000) }`. Si la queja está `PENDIENTE`, la pasa a `EN_PROCESO`. Notifica al ciudadano. |
| DELETE | `/complaints/:id` | ADMIN | Soft delete (`deletedAt`). |

Solo el agente SE asignado cambia el estado y responde; ADMIN/SUPPORT asignan, desasignan, editan, duplican y eliminan.

Todas las listas devuelven objetos anidados con la misma forma (no hay campos planos alternos): `{ id, description, status, type: { id, name }, createdBy: { id, name, lastname }, assignedTo: { id, name, lastname } | null, locationLat, locationLon, createdAt, updatedAt, responsesCount? }`. `responsesCount` solo en listas admin/soporte.

### 6.5 Tipos de queja (`/api/v1/complaints/types`)

| Método | Ruta | Rol |
|---|---|---|
| POST | `/complaints/types` | ADMIN (nombre único, 2..60) |
| PATCH | `/complaints/types/:id` | ADMIN (`{ name?, active? }`) |
| DELETE | `/complaints/types/:id` | ADMIN; si tiene quejas asociadas, rechaza 409 y sugiere desactivar |

`GET /complaints/types` devuelve activos para todos; ADMIN con `?includeInactive=true` ve todos.

### 6.6 Notificaciones (`/api/v1/notifications`)

Implementadas en backend (modelo ya existía): `GET /notifications` (mías, paginado), `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`. Sin UI en v1. Eventos que crean notificación: asignación a SE, cambio de estado (al ciudadano), respuesta a queja (al ciudadano), desasignación (al SE si estaba asignada).

### 6.7 Health

`GET /api/v1/health` `@Public()` `SELECT 1` → `{ status, database, timestamp }`.

## 7. Backend: estructura y convenciones (de Vetia)

```
backend/
  src/
    main.ts            bootstrap (helmet, compression, cookie-parser, pino-http, CORS, ValidationPipe, filtros, interceptor, Swagger dev, estático del admin en prod)
    app.module.ts      ThrottlerModule + APP_GUARD Throttler, JwtAuth, Roles; ScheduleModule
    config/            prisma.service.ts, prisma.module.ts (@Global), prisma-adapter.ts (PrismaMariaDb)
    common/
      decorators/      public, roles, current-user, skip-throttle? (no)
      dto/             pagination.dto.ts
      exceptions/      app.exception, validation.exception, error-codes
      filters/         all-exceptions.filter.ts
      guards/          jwt-auth.guard.ts, roles.guard.ts
      interceptors/    transform.interceptor.ts (envelope + sanitize)
      pipes/           validation.pipe.ts
      security/        password-policy.ts, rate-limit.ts (mensajes)
      utils/           token.util (sha256), env.util (requireJwtSecret), sanitize.util, trust-proxy.util
    modules/
      auth/            controller, service, jwt.strategy, dto/, password-reset.util.ts, cleanup service
      users/           controller, service, dto/
      complaints/      complaints.controller, complaints.service, complaint-types.controller/service (o módulo complaint-types aparte), dto/
      responses/       dentro de complaints (service respuestas) o módulo propio
      notifications/   controller, service
      audit/           audit.service (log en asignar/cambiar estado/responder/eliminar/borrar usuario)
      email/           email.service (nodemailer, templates de reset code)
      health/          controller
  prisma/
    schema.prisma, migrations/, seed.ts
  test/                jest-e2e.json, app.e2e-spec.ts
  prisma.config.ts, tsconfig*, eslint.config.mjs, .prettierrc, nest-cli.json
  Dockerfile, scripts/migrate-mongo.ts
```

Atributos copiados de Vetia: `main.ts` con `setGlobalPrefix('api/v1')`, trust proxy, no-store, CSP básica, pino con redacción de `authorization`, `cookie`, `password`, `newPassword`, salto en `/health`; `createValidationPipe` con mensajes en español; `AllExceptionsFilter` con códigos `VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `DATABASE_DUPLICATE`, `DATABASE_NOT_FOUND`, `INTERNAL_ERROR`; `TransformInterceptor` con `sanitizeResponse`; `bcryptjs` 12 rondas; `JWT_SECRET` obligatorio mínimo 32 caracteres; `DUMMY_PASSWORD_HASH` para timing; lockout con `$transaction` y `FOR UPDATE`; Swagger solo no-prod; `pino-pretty` solo no-prod.

Sin `PermissionsGuard`, `ActiveClinicGuard`, `PlanFeatureGuard`, ni `Clinic`/`ClinicGroup`: roles simples (`@Roles('ADMIN')`).

`AllExceptionsFilter` registra `requestId`; pino genera uuid por request.

Estático del admin en producción: si `ADMIN_DIST` existe (default `../admin/dist`), Express sirve assets con hash como immutable, `index.html` con `no-cache`, y fallback SPA para rutas no `/api`. Activable con `SERVE_ADMIN_STATIC=true` (default true en producción).

### 7.1 Seed

`prisma/seed.ts` idempotente (`upsert`):
- Tipos de queja: "Alumbrado", "Aseo y basura", "Vías y aceras", "Agua", "Ruidos", "Otros".
- Cuentas: `admin@quejas.local / Admin12345!` (ADMIN), `soporte@quejas.local / Soporte12345!` (SUPPORT), `se@quejas.local / Agente12345!` (SE), `ciudadano@quejas.local / Ciudadano12345!` (CIUDADANO, ci `12345678`). Contraseñas cumplen la policy; `mustChangePassword=false` en las cuentas semilla. Usuarios migrados: `mustChangePassword=false`.

## 8. Frontend administrativo (`backend-quejas/admin`)

Stack idéntico a Vetia: Vite 8, React 19, TypeScript estricto, Tailwind 4 (`@tailwindcss/vite`), React Router 7 (`BrowserRouter`), React Query 5, zustand 5, zod 4 (`@hookform/resolvers`), react-hook-form 7, sonner, lucide-react, clsx, tailwind-merge, oxlint.

Estructura espejo (recortada):

```
admin/
  index.html, vite.config.ts, tsconfig*.json, .oxlintrc.json, package.json
  src/
    main.tsx, App.tsx, index.css
    api/client.ts, api/auth.ts, api/users.ts, api/complaints.ts, api/types.ts
    stores/auth.store.ts, stores/theme.store.ts
    lib/ cn.ts, apiError.ts, session.ts, zod.ts, format.ts, date.ts, roles.ts, labels.ts
    types/index.ts
    components/ui/      Button, Card, Input, Label, FormField, Select, Textarea, PasswordInput, Modal, Badge, Table, Tabs, PageHeader, StatCard, FilterChip, SegmentedControl
    components/shared/  ConfirmModal, EmptyState, ErrorState, LoadingState, Skeleton, Pagination, FilterBar, RowActionsMenu, RouteFallback
    components/layout/  MainLayout, Sidebar, Header, ProtectedRoute, nav-config, ThemeToggle
    pages/
      login/LoginPage.tsx
      dashboard/DashboardPage.tsx
      complaints/ComplaintsPage.tsx, ComplaintDetailPage.tsx
      users/UsersPage.tsx
      complaint-types/ComplaintTypesPage.tsx
      profile/ProfilePage.tsx (o modal en header: cambio de contraseña)
      NotFoundPage.tsx
  test/*.test.mjs        (node --test, lógica pura: apiError, labels, validation, session)
```

Rutas:
```
/login
(shell protegido)
  /dashboard            todos los roles
  /complaints           ADMIN, SUPPORT     (bandeja general, filtros, asignar/desasignar/eliminar)
  /complaints/:id       ADMIN, SUPPORT, SE (SE solo si es la asignada; ciudadano no entra)
  /my-complaints        SE                (asignadas a mí; mismo componente con filtro assignedTo=me)
  /users                ADMIN
  /complaint-types      ADMIN
  /profile              todos
*                       NotFound
```

`homePathForRole`: ADMIN/SUPPORT → `/dashboard`, SE → `/my-complaints`.

Pages y comportamientos:
- **Login**: identifier + password; zod; ojo de contraseña; error inline; `mustChangePassword` → `/profile` con modal de cambio forzado no descartable; `forgot-password` como diálogo (pide email, siempre mensaje neutral) y flujo código + nueva contraseña en dos pasos dentro del mismo diálogo. El login web envía `client: 'admin'`; un ciudadano recibe 403 "Solo personal autorizado".
- **Dashboard**: 4 StatCards (total, pendientes, en proceso, realizadas) + stat "sin asignar" (admin/soporte) / "mis asignadas" (SE) + lista de últimas 5 quejas con enlace al detalle. `refetchInterval: 30s`.
- **ComplaintsPage**: FilterBar con búsqueda debounce (250ms), selects de estado, tipo y asignado, chips rápidos por estado con conteo (ADMIN/SUPPORT); tabla desktop (Descripción truncada, Tipo, Ciudadano, Estado, Asignado a, Fecha, acciones) y tarjetas móviles; paginación; acciones por fila: Ver, Asignar (modal con lista de SE y su carga), Desasignar, Eliminar (solo ADMIN, confirmación). La página `/my-complaints` del SE reutiliza el componente en modo `assigned` (llama `GET /complaints/assigned`).
- **ComplaintDetailPage**: cabecera con estado (badge), tipo, ciudadano, fechas; descripción completa; coordenadas con enlace a OpenStreetMap (no mapa embebido en v1); selector de estado solo para el SE asignado y según transiciones válidas; asignación (ADMIN/SUPPORT); formulario de respuesta solo para el SE asignado con lista de respuestas en orden cronológico (ADMIN/SUPPORT ven el detalle solo lectura: sin selector de estado ni formulario de respuesta); `refetchInterval: 20s`.
- **UsersPage**: filtros rol/estado/búsqueda (incluye soft-deleted); tabla con nombre, CI, email, rol, estado (Activo/Inactivo/Eliminado), creado, acciones (editar, cambiar rol, activar/desactivar, eliminar, restaurar si eliminado); modal de creación de empleado (rol ADMIN/SUPPORT/SE + contraseña inicial con generador visible y política mostrada) y de edición; no permite acciones destructivas sobre sí mismo; desactivar/cambiar rol/eliminar a un SE con quejas abiertas muestra el error 409 con el conteo y enlace a la bandeja filtrada por ese SE.
- **ComplaintTypesPage**: lista simple con crear, renombrar, activar/desactivar (inactivar si tiene quejas; el backend responde 409 al borrar).
- **ProfilePage**: datos propios (nombre, apellido, email) + cambio de contraseña (actual, nueva, confirmar).

Auth: access token en memoria (zustand, no persistido); `user` persistido en localStorage vía zustand persist; refresh automático con cookie HttpOnly (`withCredentials: true`) y single-flight en interceptor; 401 → refresh → retry una vez → logout + toast. Sin bootstrap bloqueante: `GET /auth/refresh` al cargar si no hay access token. Logout limpia store y redirige a `/login`.

Privacidad: nada sensible en localStorage (solo user: id, name, email, role). Sin logs de tokens.

### 8.1 Identidad visual del panel

Se reutiliza la arquitectura visual de Vetia (tokens semánticos en `index.css` con `@theme inline`, `:root` y `.dark`, escala tipográfica en tokens, radii 4/10/16/20/pill, tres sombras, un solo acento por pantalla, foco 2px, motion 120–200ms solo transform/opacity, `prefers-reduced-motion` respetado, Efecto de "calm" sin gradientes ni glass) pero con paleta y marca propias de Línea de Quejas: **no** el verde botánico de Vetia. Dirección: azul índigo profundo como primario, ámbar como atención, tipografía Plus Jakarta Sans (empaquetada vía `@fontsource/plus-jakarta-sans` para no depender de Google Fonts). El diseñador del proyecto (`designer`) fija los valores exactos de tokens y los sube al spec de implementación; prohibido hex suelto en `.tsx`.

Diferencia de marca: el nombre visible es "Línea de Quejas", con logo textual (icono lucide `Megaphone` o `ClipboardList` nunca solo).

## 9. App Expo (`complaints-line`)

Objetivo: corregir contrato y bugs, subir calidad de UX sin rediseño ni features nuevas.

### 9.1 Capa API

- Un solo `src/api/client.js`: axios con `baseURL = process.env.EXPO_PUBLIC_API_URL` (fallback `https://backend-quejas-production.up.railway.app/api/v1`), interceptor request que agrega `Authorization: Bearer <accessToken>` desde memoria + AsyncStorage, interceptor response con refresh single-flight (POST `/auth/refresh` con `{ refreshToken }`; ante 401 reintenta una vez; si falla, limpia sesión y navega a Login), errores normalizados a `ApiError { message, status, code }`. El login de la app envía `client: 'app'`.
- Elimina `src/api/auth.jsx`, `src/api/ciudadanoApi.jsx` (y su doble `Bearer`, `header:` typo, `AsyncStorage.getItem` sin await, `logout` roto, URLs hardcodeadas). Nueva organización: `src/api/auth.js`, `src/api/complaints.js`.
- Endpoints usados: `/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/logout`, `/auth/me`, `/auth/forgot-password`, `/auth/change-password`, `/complaints` (POST), `/complaints/mine`, `/complaints/mine/responses`, `/complaints/types`.
- Respuesta del envelope: todos los parseos la usan; update tras envelope: `getComplaints` espera `{data, meta}`.
- Base URL se lee SOLO de `EXPO_PUBLIC_API_URL`; se actualiza `.env` (y se agrega a `.gitignore` con `.env.example`); `.env` actual se deja documentado sin secretos.

### 9.2 Sesión y navegación

- `AuthContext`: estado `{ user, accessToken, isLoading }`; acciones `login`, `logout`, `refresh`, `restore`. Persiste `user` + `refreshToken` en AsyncStorage; bootstrap: lee refreshToken, llama `/auth/refresh` para obtener sesión si sigue vigente; si falla queda deslogueado sin pantalla de error.
- Se elimina la persistencia de ruta inicial y de tab activo en AsyncStorage que rompe el arranque; el stack se decide exclusivamente por sesión. Tras login, el stack autenticado arranca en `HomeTabs` con tab inicial `Quejas` (sin `navigate('Quejas')` desde otro navegador).
- `logout`: llama API, limpia estado y storage SIEMPRE (aunque la API falle), y el cambio de estado desmonta el stack.
- Roles: si el usuario autenticado no es `CIUDADANO`, se muestra mensaje "Esta app es para ciudadanos" y se cierra sesión.

### 9.3 Pantallas

- **Login**: identifier (CI) + contraseña, validación no vacíos, error legible (credenciales, bloqueo, red), loading en botón, enlaces a Registro y Olvidé mi contraseña.
- **Register**: campos con validaciones en cliente (email, CI numérica, contraseña con policy: 8+ con mayúscula, minúscula, dígito y símbolo, confirmación), mensajes por campo, loading, error de servidor por campo (`fields[]`).
- **ForgotPassword**: email validado, mensaje neutral de confirmación, loading.
- **Home (Quejas)**: lista con pull-to-refresh, estados vacío ("Aún no has creado quejas") / error con reintento / loading skeleton; tarjeta con tipo, estado (badge con color y texto), descripción, fecha legible, coordenadas solo si ubican; tras crear una queja se recarga la lista.
- **ComplaintFormModal**: sin GPS automático al montar; botón "Usar mi ubicación" y selección en mapa; validación de descripción (10..2000) y tipo obligatorio; loading en envío; errores del backend; cierre y refresco de lista; estado de permiso denegado con texto claro.
- **ResponsesScreen**: lista de respuestas con tipo, estado, texto de respuesta, agente, fecha; estados vacío/error/carga; pull-to-refresh.
- **FeedbackScreen** (todas las quejas): según contrato nuevo las quejas de `mine` ya traen tipo/estado; se mantiene como vista de "Todas mis quejas"… *decisión del builder: revisar si la pantalla aporta valor duplicando Quejas; si no, se elimina y la tab se va.* (Ver §11.)
- **ProfileScreen**: datos del usuario (`/auth/me`), editar nombre/apellido/email, cambio de contraseña aparte (actual + nueva + confirmación), cerrar sesión; estados de carga/error; sin enviar campos vacíos.
- **Input/Button**: props para `label`, `error`, `helper`, `loading`, `disabled`, `keyboardType`, `autoCapitalize`, `textContentType`, `accessibilityLabel`; tamaños táctiles mínimos 44; `Button` con spinner y `aria-busy` equivalente (`accessibilityState`).
- Se elimina `LogoutButton` (muerto), imports sin usar, logs de token y `console.error` ruidosos en producción (guard `__DEV__`).
- Estilo: se mantiene la línea visual actual (tarjetas, azul/blanco) con pulido: usar tokens(colores constantes en `src/theme.js`), tipografía consistente, espaciado 4/8, status badges con texto + color, safe areas.
- `app.json`: quitar plugin `expo-router`; agregar config iOS (`bundleIdentifier` `com.rdlfcantillana.complaintsline`, `supportsTablet: false`); `eas.json` `preview` usa `EXPO_PUBLIC_API_URL` al nuevo `/api/v1`; quitar `debug.keystore` de git; `.env` fuera de git; `index.js` muerto se elimina o se configura correctamente (`main`); deps no usadas se eliminan (expo-router, expo-linking, expo-updates, expo-system-ui, react-native-geolocation-service, react-native-websocket, @expo/metro-runtime si nadie lo importa); `react-native-maps`: dejar config Android con API key ausente — *decisión del builder:* si no hay key, usar fallback de coordenadas sin mapa o WebView estático? Se mantiene mapa y se documenta que requiere key en `app.json` (Android) para builds.

### 9.4 Verificación app

`npx expo export --platform web` como compilación (o `npx expo-doctor`), pruebas unitarias de módulos puros (api errors, validaciones) con `node --test` si aplica, y prueba manual con Playwright web contra backend local (login, crear queja, ver respuestas, perfil, logout) documentada con screenshots 360/768.

## 10. Migración de datos Mongo → MySQL (bloqueante para el corte)

Decisión del usuario: los datos reales de producción se migran y el corte es directo (sin ventana de compatibilidad con rutas viejas). El script y su ensayo son requisito de despliegue; backup de Mongo antes de ejecutar.

Script `backend/scripts/migrate-mongo.ts` (`tsx`), `MONGO_URI` + `DATABASE_URL`:
- Lee `users` + `user_roles` (roles por nombre) → `User` (password hash bcrypt se conserva; `ci` a String; email a minúsculas; rol primero de `[admin, support, se, ciudadano]`; usuarios sin rol → `CIUDADANO`).
- `complaint_types` → `ComplaintType`.
- `complaints` → `Complaint` (status_id → nombre mapeado a enum: `pendiente|en proceso|realizado`; type_id; createdBy; assignedTo; location_coordinates → lat/lon; createdAt conservado).
- `responses` → `ComplaintResponse`; `notifications` → `Notification`.
- Idempotente por clave natural (email/ci, nombre de tipo, `(complaintId, response, createdAt)` aproximado → se omite si ya existe con mismo `complaintId` + `createdAt`). Reporta conteos y saltados; nunca borra datos en Mongo.

## 11. Decisiones dejadas al builder

- Paleta exacta, tipografía y tokens finales del panel admin (los fija la lane de diseño con `designer`/skills; debe cumplir WCAG AA en claro y oscuro).
- Eliminar o conservar la pantalla Feedback de la app (duplicaba Quejas): el builder decide mirando la utilidad; si conserva, renombrar a "Todas mis quejas" y eliminar `getAllComplaints` duplicado.
- Nombre de los archivos de servicio de respuestas (módulo propio vs dentro de complaints).
- `locationLat/Lon` requeridos: en app se exigen al crear; en API son opcionales para no romper quejas antiguas sin coordenadas.
- Formato `ci`: solo dígitos, 5..10 longitud.
- `refetchInterval` exacto en admin (20–30 s).
- Cómo verificar la app si no hay emulador: export web + Playwright contra backend local, o solo `expo export`.

## 12. Entorno local y despliegue

- `backend-quejas/docker-compose.yml`: `db` (mysql:8, puerto 13308→3306, base `quejas`, healthcheck) y `mailpit` opcional (perfil `mail`, SMTP 1025, UI 8025).
- `.env.example` backend: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas`, `JWT_SECRET`, `PASSWORD_RESET_SECRET?` (fallback JWT_SECRET), `PORT=4000`, `FRONTEND_URL=http://localhost:5173`, `ADMIN_ORIGINS?`, `NODE_ENV`, `LOG_LEVEL`, `TRUST_PROXY`, `SMTP_*`, `MAIL_FROM`, `THROTTLE_LIMIT?`, `SERVE_ADMIN_STATIC?`, `ADMIN_DIST?`.
- Scripts `backend/package.json`: `start:dev` (nest start --watch), `build`, `start:prod` (`node dist/src/main`), `prisma:*`, `test`, `test:e2e`, `lint`, `format`, `typecheck`.
- Admin: `admin/.env.example` con `VITE_API_URL=/api/v1` (proxy Vite a `http://localhost:4000`).
- Deploy Railway: servicio API desde `backend/` con `DATABASE_URL` de MySQL Railway; el admin compilado se sirve desde la misma API (`SERVE_ADMIN_STATIC=true`). La app Expo apunta a `https://backend-quejas-production.up.railway.app/api/v1`. Rutas viejas (`/api/user/*`, `/api/ciudadano/*`, `/api/admin/*`, `/api/support/*`, `/api/se/*`) no se mantienen en Nest: el corte es directo y la única app válida es la actualizada.
- El repo `backend-quejas` se reorganiza: legacy Express (`server.js`, `Controller/`, `Database/`, `routes/`, `Pages/`, `services/`, `socket.js`, `components/`, `main.jsx`, `App.jsx`) se elimina cuando la API nueva y el admin estén en verde. Se conserva la historia git.

## 13. Verificación (criterios de aceptación)

Backend:
- `npx tsc --noEmit -p tsconfig.json` limpio.
- `npx eslint "src/**/*.ts" "test/**/*.ts" --max-warnings=0` limpio.
- `npx jest --silent` verde: unitarios (servicios: auth lockout/refresh rotation/reset, complaints reglas de transición y alcance por rol, users, sanitize) + e2e (`app.e2e-spec.ts` con `supertest` contra MySQL `quejas_test`): login, refresh, registro, crear queja, listar mine, asignar, cambiar estado, responder, permisos por rol (403/404), envelope y errores.
- `prisma migrate deploy` y `prisma migrate diff --exit-code` sin cambios.
- Prueba manual/curl documentada: seed corre; login de las 4 cuentas demo; password hash nunca aparece en respuestas (grep de respuestas).
- `GET /api/v1/health` 200.

Admin:
- `npx tsc -b --noEmit`, `npm run lint`, `npm run build` limpios.
- `npm test` (node --test) verde para lógica pura.
- Navegador real (Playwright MCP) contra backend local: login, dashboard, bandeja con filtros/asignación, detalle/responder/estado, usuarios (crear/editar/eliminar), tipos, perfil/cambio de contraseña, logout. Responsive 360/768/1280, tema claro y oscuro, `prefers-reduced-motion`, teclado (focus visible, recorrido), sin desbordes horizontales.
- `impeccable detect` sobre el admin sin hallazgos no justificados; contraste AA verificado.

App Expo:
- `npx expo export --platform web` (o `--platform android`) sin errores; `EXPO_PUBLIC_API_URL` apunta a la API nueva; ninguna URL hardcodeada en `src/`.
- Flujo verificado contra backend local en web: registro, login, crear queja con tipo y ubicación, ver queja en lista, ver respuesta, perfil (ver/editar/cambiar contraseña), logout, re-login, token expirado → refresh automático.
- `grep` sin `Bearer ${` duplicado, sin `console.log` de tokens, `.env` fuera de git.

Global:
- `.env` reales fuera de git en ambos repos; `.env.example` actualizados.
- `README.md` en `backend-quejas` con arranque local, credenciales semilla, comandos de verificación y arquitectura de carpetas.

## 14. Fuera de alcance (v1, anotado)

- Socket.IO / realtime por websockets.
- Campana de notificaciones en admin y app.
- Mapa embebido en detalle de queja (se usa enlace externo).
- Fotos/adjuntos en quejas.
- Exportación CSV de quejas.
- iOS build en EAS.

## 15. Adenda 2026-12-31 — Realtime por WebSocket (v2)

Decisión del usuario: todo cambio de estado, asignación, respuesta y notificación se propaga por WebSocket; el polling queda solo como respaldo.

- Gateway Socket.IO en el backend NestJS (mismo puerto, path `/socket.io`), handshake autenticado con access JWT (`handshake.auth.token`), rechazo de cuentas deleted/inactivas/`mustChangePassword`. Rooms `user:<id>` para todos y `staff` para ADMIN/SUPPORT.
- Eventos servidor→cliente (detalle en `docs/superpowers/plans/2026-12-31-realtime-sockets.md`): `complaint.created`, `complaint.updated`, `complaint.response.created`, `complaint-type.changed`, `notification.created`.
- Panel admin: `socket.io-client`, invalidación de React Query por evento; `refetchInterval` de respaldo a 60 s. Proxy Vite `/socket.io` con `ws: true`.
- App Expo: `socket.io-client`; pantallas recargan silenciosamente al recibir eventos; reconexión al rotar token.
- Verificación: E2E Playwright de dos contextos exigiendo propagación < 3 s sin recargar ni cambiar de pestaña.

## 16. Adenda 2026-12-31 (v4) — Cerrando huecos del admin

Según análisis del panel (ver `docs/superpowers/plans/2026-12-31-v4-admin-completo.md`):
- Prioridad y SLA: enum `Priority { BAJA, MEDIA, ALTA }`, `dueAt` por `SLA_HOURS = { ALTA: 24, MEDIA: 72, BAJA: 168 }`, filtros `priority`, `unassigned`, `overdue`, orden `createdAt|updatedAt|priority|dueAt|status`.
- Editar queja (ADMIN) y marcar duplicada (`duplicateOfId`), acciones masivas `bulk-assign|bulk-unassign|bulk-delete`.
- Plantillas de respuesta (`/response-templates`), ajustes de entidad (`/settings`: `org.name`, `org.supportEmail`), auditoría global (`/audit`), notificaciones a soporte/admin al crear queja + filtro `unread` y `complaintId` en items, gestión de sesiones (`revoke-sessions`, `force-password-change`), `lastLoginAt`, exports de usuarios y analítica, analítica con rango y nuevas métricas.
- Admin: notificaciones, plantillas, auditoría, ajustes, mapa Leaflet (`/map`), PWA, command palette ⌘K, error boundary, orden/filtros/bulk en bandeja, badges de prioridad/SLA, último acceso y acciones de usuario.
- App Expo: sin cambios funcionales; consume endpoints aditivos.

## 17. Adenda 2026-12-31 (v5) — Estado ANULADA y SLA al reabrir

- Nuevo estado terminal `ANULADA` con motivo (`CancelReason`: `DUPLICADA`, `NO_PROCEDE`, `FUERA_DE_ALCANCE`, `RETIRADA_POR_CIUDADANO`, `OTRO`) y nota opcional; campos `cancelledAt`, `cancelReason`, `cancelNote`.
- `POST /complaints/:id/cancel` (ADMIN, SUPPORT) solo sobre `PENDIENTE`/`EN_PROCESO`; notifica al ciudadano y al SE asignado; audit `complaint.cancel`; emite `complaint.updated`. ANULADA es terminal: no se edita, reasigna, desasigna, duplica, responde ni reabre.
- Vencidas, "sin asignar", carga por agente y analítica excluyen ANULADA; analítica expone `porEstado.ANULADA` y `anuladas`; export CSV agrega `motivo_anulacion`. Una queja anulada no bloquea desactivar/eliminar al SE (no cuenta como abierta).
- Reabrir una `REALIZADO` recalcula `dueAt = ahora + SLA(prioridad)`.
- App ciudadana: muestra Anulada + motivo/nota y oculta Calificar/Reabrir/Comentar. Admin: botón "Anular queja" con modal (motivo + nota), estado anulada en el pipeline, chips/filtro y tarjeta de Anuladas.
