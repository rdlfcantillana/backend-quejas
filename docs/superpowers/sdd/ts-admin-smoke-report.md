# Admin tests en TypeScript y smoke script de endpoints

Fecha: 2027-01-01
Rama: `rudolfdev`

## Alcance

### JOB 1 — Tests de admin en TypeScript

- Se renombraron con `git mv` los **26** archivos `admin/test/*.test.mjs` existentes a
  `admin/test/*.test.ts` (el encargo mencionaba 21; el repo tenía 26 archivos versionados).
- Los tests siguen importando los módulos fuente como `.ts` (por ejemplo
  `../src/lib/apiError.ts`) y los archivos de contrato siguen leyendo el código fuente como
  texto. No se debilitó ninguna aserción.
- Se convirtieron a TypeScript erasable (sin `enum` ni `namespace`):
  - Anotaciones de tipo en helpers (`read(p: string): string`, `walk(dir: string): string[]`,
    `apiError(status: number, data: unknown): MockApiError`, `complaint(overrides: Partial<ComplaintListItem> = {}): ComplaintListItem`).
  - `interface`/tipos para fixtures (`MockApiError`, manifest PWA tipado) y
    `import type { ComplaintListItem } from '../src/types/index.ts'` en `v4b-admin.test.ts`.
  - Ajustes de fixtures para reflejar los tipos actuales (contrato `ANULADA` en `counts`,
    campos de anulación `cancelledAt`/`cancelReason`/`cancelNote`, literales `as const`,
    `assert.ok` sobre valores opcionales en fechas, `number | null` en throttle de refresh).
  - `admin/test/scaffold.test.ts` ahora espera el script de test con `.ts`.
- `admin/package.json`: `"type": "module"` ya estaba presente; script actualizado a
  `"test": "node --test \"test/*.test.ts\""`.
- `admin/README.md`: requisito Node 24+ (type stripping nativo) y comando de test actualizado.
- `.github/workflows/ci.yml`: job `admin` actualizado a Node 24 para ejecutar los tests `.ts`
  con type stripping nativo; el script de CI ya usa `npm test`.
- No quedan archivos `.js`, `.jsx` ni `.mjs` bajo `admin/src` ni `admin/test`. Solo quedan
  configs TypeScript/JSX y `vite.config.ts`.
- Los enlaces a `*.test.mjs` que quedan en `docs/superpowers/plans/` y reportes históricos de
  `docs/superpowers/sdd/` se dejaron intactos por ser registros de tareas anteriores.
- `tsconfig.app.json` sigue incluyendo solo `src`; los tests se validaron aparte con TypeScript
  estricto sin modificar el build de la app.

### JOB 2 — Smoke script exhaustivo de endpoints

- Creado `backend/scripts/smoke-endpoints.ts`.
- Script agregado en `backend/package.json`: `"smoke": "tsx scripts/smoke-endpoints.ts"`.
- Base URL por `SMOKE_BASE_URL` (default `http://localhost:4010/api/v1`); usa `fetch` global,
  `node:assert/strict` y `tsx` (sin dependencias externas nuevas).
- Inicia sesión con las 4 cuentas semilla (`admin`, `soporte`, `se`, `ciudadano` con
  `client: "app"`), registra un ciudadano temporal con email `smoke+<ts>@quejas.local` y CI
  única de 9 dígitos, y recorre todos los controladores de `backend/src/modules`:
  - `health`: `GET /health`.
  - `auth`: register, login multi-rol, refresh rotation cookie-less y rechazo del token rotado,
    me GET/PATCH, change-password (ciudadano temporal y empleado temporal + login con nueva
    contraseña), forgot-password neutral, verify-reset-code inválido (400), reset-password con
    token inválido (400), logout con sesión fresca y rechazo de refresh posterior.
  - `users`: listado con filtros (`role`, `isActive`, `q`, `deleted`), `se/workload`, detalle,
    creación de empleado SE temporal con `mustChangePassword=true` y verificación de
    `403 PASSWORD_CHANGE_REQUIRED`, cambio de contraseña para desbloquear, PATCH de nombre,
    revoke-sessions, `:id/complaints`, export CSV (`text/csv`), force-password-change (nuevo
    403), delete soft, listado `deleted=true`, restore (201).
  - complaints types: GET activos, POST, PATCH rename, GET `includeInactive=true` como admin,
    DELETE.
  - complaints: creación como ciudadano con lat/lon, `mine`, `mine/responses`, listado con
    filtros (`status`, `priority`, `unassigned`, `overdue`, `createdById`, `q`, `sort/order`),
    stats, export CSV (`text/csv` y cabecera `motivo_anulacion`), analytics con `from`/`to` y
    export CSV, detalle por roles (ADMIN/SUPPORT/CIUDADANO dueño/SE no asignado 404), edición
    ADMIN (descripción/tipo/prioridad), edición SUPPORT solo prioridad y 403 si toca
    descripción, assign → unassign → assign, bandeja y detalle del SE asignado, transición
    EN_PROCESO → response → REALIZADO, rating, mensajes POST/GET, historial, reopen con
    recálculo de `dueAt`, ruta de anulación (PENDIENTE → 201 ANULADA con motivo/nota; REALIZADO
    → 409), duplicado, bulk assign/unassign/delete de dos quejas temporales, DELETE soft y
    404 posterior, y probes de denegación (ADMIN status/responses 403, SE no asignado 404,
    CIUDADANO ajeno 404, anónimo 401, SE en ruta admin 403).
  - `notifications`: unread-count, listado, listado `unread=true`, marcar leída por id,
    read-all y verificación de unread-count en 0.
  - `response-templates`: GET como SE, POST/PATCH/DELETE como ADMIN.
  - `settings`: GET público sin token, PATCH admin y verificación pública del cambio;
    cleanup restaura los valores originales.
  - `audit`: listado con filtros `action=complaint.*` (prefijo), `entityType`, `actorId` y
    `from`/`to`.
- Cleanup: soft-delete de las quejas temporales activas, restauración de settings originales y
  DELETE de empleado temporal restaurado y del ciudadano temporal (con verificación 404).
  Los endpoints no ofrecen borrado físico de usuarios/quejas/auditoría, por lo que quedan
  filas soft-deleted y registros de auditoría; nada temporal queda visible en listados.
- No fue necesario modificar código de backend ni reiniciar los servidores locales (API 4010
  y admin Vite 5199 permanecieron activos).

## Verificación

### Admin

```text
cd admin && npm test
ℹ tests 194
ℹ suites 0
ℹ pass 194
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

```text
cd admin && npx tsc -b --noEmit
(exit 0)

cd admin && npm run lint
> oxlint --deny-warnings
(exit 0)

cd admin && npm run build
✓ built in 173ms
(exit 0)
```

Chequeo estricto adicional de los tests (sin tocar `tsconfig.app.json`):

```text
cd admin && npx tsc --ignoreConfig --noEmit --strict --module esnext \
  --moduleResolution bundler --target es2022 --allowImportingTsExtensions \
  --skipLibCheck --types node test/*.ts
(exit 0)
```

### Backend / smoke

```text
cd backend && npx tsc --noEmit -p tsconfig.json
(exit 0)

cd backend && npx eslint scripts/smoke-endpoints.ts --max-warnings=0
(exit 0)

cd backend && npm run smoke
RESUMEN: 124 PASS, 0 FAIL, 124 total
(exit 0)
```

Resumen final del smoke: **124 PASS, 0 FAIL, 124 total**. Sin fallos.

## Archivos tocados

- `admin/test/*.test.ts` (26, renombrados desde `.mjs`)
- `admin/package.json`
- `admin/README.md`
- `.github/workflows/ci.yml`
- `backend/package.json`
- `backend/scripts/smoke-endpoints.ts` (nuevo)
- `docs/superpowers/sdd/ts-admin-smoke-report.md` (nuevo)
