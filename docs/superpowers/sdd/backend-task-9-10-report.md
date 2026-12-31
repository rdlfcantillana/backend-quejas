# Backend Tasks 9–10 Report — Health/bootstrap/e2e smoke and Mongo → MySQL migration

**Status:** COMPLETE
**Commits:**
- `59898a1` — `feat(api): wire app module, bootstrap hardening, swagger, static admin serving and smoke e2e`
- `45376b7` — `feat(migration): add idempotent mongo to mysql migration script with pure mappers and dry-run`
**Date:** 2026-12-30

## Task 9 — Health, AppModule, bootstrap, Swagger, static admin and e2e smoke

### Scope implemented

- Created `backend/src/modules/health/health.controller.ts` and `health.module.ts`:
  - `@Public()` `@Controller('health')` with `GET /api/v1/health`.
  - Runs `$queryRaw` `SELECT 1` and returns `{ status: 'ok', database: 'connected', timestamp }`; on failure returns `{ status: 'error', database: 'disconnected', timestamp }`.
- Created `backend/src/common/security/csp.ts`:
  - `servesHttps(env)` and `buildCspDirectives(env)` copied from the Vetia reference (`scriptSrc` self/hash, `imgSrc` self/data/blob, `frameAncestors none`, `upgradeInsecureRequests` only under HTTPS).
- Created `backend/src/app.setup.ts`:
  - `configureApp(app, env?)` sets prefix `api/v1`, trust proxy from `TRUST_PROXY`, `cookieParser`, `compression`, `Cache-Control: no-store` for `/api/*`, global `ValidationPipe`, `AllExceptionsFilter` and `TransformInterceptor`.
- Created `backend/src/main.ts`:
  - Timezone default `America/Caracas`, `dotenv/config`, `configureApp`, helmet with CSP directives, `pinoHttp` with redaction of authorization/cookie/set-cookie/password/currentPassword/newPassword/refreshToken, UUID request id, health auto-log ignored, `userId` custom prop, `pino-pretty` only outside production.
  - CORS origins from comma-separated `FRONTEND_URL` plus `ADMIN_ORIGINS`, trimmed/filtered, `credentials: true`.
  - Static admin serving when `SERVE_ADMIN_STATIC=true` or when unset in production; `ADMIN_DIST` default `../admin/dist`; immutable `/assets/`, `no-cache, must-revalidate` for HTML; SPA fallback for non-`/api` HTML requests without file extension.
  - Swagger at `/api/docs` only when `NODE_ENV !== 'production'` with title `Línea de Quejas API`, version `1.0` and bearer auth.
  - Exported `bootstrap()`; `PORT` default 4000.
- Updated `backend/src/app.module.ts` with full module wiring and global guards in order `ThrottlerGuard`, `JwtAuthGuard`, `RolesGuard`, `PasswordChangeGuard`; `ScheduleModule.forRoot()`; throttler 60 s / `THROTTLE_LIMIT` or 60 with `IP_RATE_LIMIT_MESSAGE`.
- Updated `backend/test/test-app.ts` to compose `AppModule` and delegate global setup to `configureApp`.
- Updated `backend/src/app.module.spec.ts` to set test `JWT_SECRET` and `DATABASE_URL` before dynamically importing the now fully wired `AppModule` (the previous empty module did not require either).

### Tests written (TDD)

- `backend/src/modules/health/health.controller.spec.ts`: ok/connected on `SELECT 1`; error/disconnected on query failure.
- `backend/test/app.e2e-spec.ts`: health 200 with status/database/timestamp; success envelope; 404 envelope `NOT_FOUND`; protected route without token 401 `INVALID_CREDENTIALS`; garbage Bearer 401; malformed cookie 401/403 JSON envelope; `Cache-Control: no-store` under `/api/*`.
- `backend/test/seed.e2e-spec.ts`: seed state has the 6 exact complaint types and 4 exact demo accounts; login works for all 4 accounts with their correct client (`admin` for staff, `app` for citizen).

### TDD and verification evidence

- Red: `npx jest src/modules/health` → FAIL, `Cannot find module './health.controller'`.
- Green: `npx jest src/modules/health` → 1 suite, 2 tests passed.
- Seed idempotence: ran `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test npx tsx prisma/seed.ts` twice → both succeeded.
- E2E: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/app.e2e-spec.ts test/seed.e2e-spec.ts` → 2 suites, 9 tests passed.
- Manual start of built app (`node dist/src/main.js`, dev): `GET /api/v1/health` returned 200 envelope with `status: ok`, `database: connected`; `GET /api/docs` returned 200.
- `npm run typecheck` → passed.
- `npm run lint` → passed, 0 warnings.
- Full unit suite: `npx jest --silent` → 25 suites, 134 tests passed.

## Task 10 — Mongo → MySQL migration script

### Scope implemented

- Created `backend/scripts/migrate-mongo.mappers.ts`:
  - `pickRole` priority admin > support > se > ciudadano, fallback `CIUDADANO`; case/space tolerant.
  - `mapStatusName` maps `pendiente`, `en proceso`, `realizado` after trim/lowercase; unknown fallback `PENDIENTE`.
  - `normalizeCi` strips dots and trims; `normalizeEmail` trims/lowercases.
  - `mapCoordinates` returns nullable finite numeric lat/lon.
  - `mapComplaintCreateInput` preserves `createdAt`/`updatedAt`, maps type/status/creator/assignee/coordinates, returns `null` when creator or type is unmapped.
  - Exported `Counter`, `MigrationReport`, `OldComplaintDoc`, `ComplaintRefs` and safe conversion helpers.
- Created `backend/scripts/migrate-mongo.ts`:
  - CLI reads `MONGO_URI` and `DATABASE_URL`, throws clear messages when missing, supports `--dry-run` and prints the final `MigrationReport` JSON to stdout; logs errors and exits 1 on failure.
  - Read-only Mongo access (`users`, `user_roles`, `roles`, `complaint_types`, `statuses`, `complaints`, `responses`, `notifications`), plus fallback to Mongoose pluralized aliases `userroles` and `types` if the primary collection is empty.
  - Idempotent creates/skips for users (email/ci), complaint types (name), complaints (`createdById + description + createdAt`), responses (`complaintId + createdAt`), notifications (`userId + createdAt + message`), using natural keys and preserving the old-to-new id maps.
  - `--dry-run` performs no Prisma writes but uses synthetic UUIDs so downstream planned counters still reflect what a real run would create/skip.
  - Always closes Mongo client and Prisma in `finally`.
- Created `backend/scripts/migrate-mongo.mappers.spec.ts` with 7 tests matching the plan names.

### Tests written (TDD)

- `backend/scripts/migrate-mongo.mappers.spec.ts`: role priority/fallback; status mapping/case/spacing/unknown; CI normalization from number and dotted string; email normalization; coordinate null/missing and numeric values; complaint mapping with dates/status/type and null returns for missing creator or type.

### TDD and verification evidence

- Red: `npx jest scripts/migrate-mongo.mappers.spec.ts -t "pickRole"` → FAIL, `Cannot find module './migrate-mongo.mappers'`.
- Green: `npx jest scripts/migrate-mongo.mappers.spec.ts` → 1 suite, 7 tests passed.
- `npm run typecheck` → passed.
- `npm run lint` → passed, 0 warnings.
- CLI missing-env check: running `scripts/migrate-mongo.ts --dry-run` without `MONGO_URI` printed `MONGO_URI no está definida. Define la conexión a MongoDB antes de migrar.` and exited 1.

## Concerns

- No live Mongo instance was available, so the CLI was not exercised end-to-end against real Mongo data; mapper logic is unit-tested and the CLI compiles/lints/runs through the validation and error paths.
- The plan lists legacy collections `complaint_types` and `user_roles`, but the legacy Mongoose models in this repo (`Database/complaint_type.js` model `'type'` and `Database/user_role` model `'UserRole'`) may have persisted as `types` and `userroles`. The CLI now falls back to those aliases when the primary collection is empty; verify the actual prod collection names before the cutover backup/run.
- `seed.e2e-spec.ts` assumes the seed was run twice beforehand, as specified in the plan Step 4 commands; it validates the resulting state and logins rather than invoking the seed script itself.
- The static admin serving path was not browser-verified because `admin/dist` does not exist in this task's scope; implementation mirrors the Vetia pattern and was build/typecheck verified.
