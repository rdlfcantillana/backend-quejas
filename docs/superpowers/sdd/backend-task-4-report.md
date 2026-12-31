# Backend Task 4 Report

**Task:** Módulo Auth completo + Email
**Status:** COMPLETED
**Commit:** `763e38b7689d6574ad85091482a7766a6c8ada53` — `feat(auth): add login with client discriminator, refresh rotation, reset by code and email service`
**Branch:** `main`

## Files Created

- `backend/src/modules/email/email.module.ts`
- `backend/src/modules/email/email.service.ts`
- `backend/src/modules/email/email.config.ts`
- `backend/src/modules/email/email.errors.ts`
- `backend/src/modules/email/email.template.ts`
- `backend/src/modules/email/email.config.spec.ts`
- `backend/src/modules/email/email.template.spec.ts`
- `backend/src/modules/auth/auth.module.ts`
- `backend/src/modules/auth/auth.controller.ts`
- `backend/src/modules/auth/auth.service.ts`
- `backend/src/modules/auth/auth.dto.ts`
- `backend/src/modules/auth/jwt.strategy.ts`
- `backend/src/modules/auth/password-reset.util.ts`
- `backend/src/modules/auth/password-reset-cleanup.service.ts`
- `backend/src/modules/auth/password-reset.util.spec.ts`
- `backend/src/modules/auth/auth.service.spec.ts`
- `backend/src/modules/auth/password-reset-cleanup.service.spec.ts`
- `backend/src/common/guards/guards.spec.ts`
- `backend/test/jest-e2e.json`
- `backend/test/test-app.ts`
- `backend/test/auth.e2e-spec.ts`

## Implementation Notes

### Email module

- `resolveEmailConfig` copied from Vetia with branding adapted: default sender `no-reply@quejas.local`, default name `Línea de Quejas`, `configured` true only when `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS` are present.
- `EmailService.sendPasswordResetCode(to, code, ttlMinutes = 10)` builds the pinned Spanish body lines and subject `Tu código de recuperación`; delivery failures are logged and returned as `false`, never thrown to the controller.
- `renderEmailHtml` keeps the Vetia safe template behavior (HTML escaping, code block for `Tu código de recuperación es: <6 digits>`, http(s) links only) with `Línea de Quejas` branding. Colors use `rgb(...)` notation to satisfy the global constraint forbidding hex color literals.

### Auth module

- Constants exported from `auth.service.ts`: `ACCESS_TOKEN_TTL = '15m'`, `REFRESH_TTL_MS = 7 days`, `MAX_FAILED_ATTEMPTS = 5`, `LOCK_MS = 15 min`, `BCRYPT_ROUNDS = 12`, `DUMMY_PASSWORD_HASH`, `REFRESH_COOKIE = 'ql_rt'`.
- `login`: identifier lookup by email (lowercased) or CI (digits only), disabled/soft-deleted accounts rejected with 403 `ACCOUNT_DISABLED`, lockout reservation in `$transaction` with `SELECT ... FOR UPDATE`, dummy bcrypt compare for unknown identifiers, 5th failed attempt sets `lockedUntil = now + 15 min` and next attempt returns 403 `ACCOUNT_LOCKED`, client discriminator rejects `CIUDADANO` on `admin` and staff on `app` with pinned messages, successful login resets counters and stores sha256 of the UUID v4 refresh token.
- `refresh`: single transaction that validates the stored token, conditionally deletes by `{ id, expiresAt: { gt: now } }`, rejects count 0 with 401 `REFRESH_INVALID`, validates the user is present/active/not deleted, creates the rotated row and returns a new session.
- `register`: lowercases/trims input, rejects soft-deleted email or CI with the pinned 409 disabled message and active duplicates with the pinned 409 messages, creates only `CIUDADANO`.
- `logout`, `me`, `updateMe`, `changePassword` (verifies current password, rehashes, clears `mustChangePassword`, revokes refresh tokens and issues a fresh session), `forgotPassword` (always resolves, invalidates previous unconsumed codes, stores HMAC code hash + 10 min expiry, sends email inside try/catch), `verifyResetCode` (latest unconsumed unexpired code, 5-attempt cap, increments attempts on mismatch, burns code and issues 43-char base64url reset token for 15 min), `resetPassword` (validates token hash + `tokenExpiresAt > now` + `consumedAt != null`, rehashes password, burns token, revokes refresh tokens).
- `JwtStrategy` uses `requireJwtSecret()`, rejects missing/deleted/inactive users with 401 `Token inválido o expirado`, and returns `AuthenticatedUser`.
- `AuthController` sets `ql_rt` cookie only for non-`app` login, refreshes the cookie on refresh/change-password, clears it on logout with matching path `/api/v1/auth`, `sameSite: 'lax'`, `httpOnly`, `secure` only in production, `maxAge` 7 days. `@AllowPasswordChange()` is applied to `GET me`, `PATCH change-password` and `POST logout`. Throttle limits read the documented env overrides.
- `AuthModule` registers `JwtModule` with `requireJwtSecret()` and `expiresIn: '15m'`, imports `PassportModule` and `EmailModule`, exports `AuthService` and `JwtModule`.
- `PasswordResetCleanupService` runs `@Cron('20 3 * * *', { timeZone: 'America/Caracas' })` with 7-day unused / 30-day used retention.

## Deviations / Notes

- Refresh tokens use Node's `crypto.randomUUID()` instead of the `uuid` package. The installed `uuid@14` is ESM-only and broke Jest loading of `AuthService` (commonjs `ts-jest` cannot require it). `crypto.randomUUID()` still produces a standard UUID v4 opaque refresh token.
- `test/test-app.ts` imports `[AppModule, PrismaModule, AuthModule]`. `AppModule` is intentionally empty until Task 9, and `PrismaModule` must be registered in the graph for `AuthService`/`JwtStrategy` to resolve `PrismaService`; Task 9 will replace `test-app.ts` to delegate to `configureApp`.
- `AuthController` applies `@UseGuards(JwtAuthGuard, RolesGuard, PasswordChangeGuard)` at controller level so routes are protected before Task 9 wires the global `APP_GUARD` chain. This is redundant but harmless once Task 9 adds the globals.
- Endpoints that return `refreshToken` or `resetToken` (login, refresh, change-password, verify-reset-code) return an explicit `{ success: true, message, data }` envelope. `TransformInterceptor` runs `sanitizeResponse`, which strips keys named `refreshToken` and `resetToken` per Task 3 contract; without the explicit envelope the tokens required by the API contract would be removed from HTTP responses. Public user objects never include `passwordHash`.
- The mandatory change-password e2e test keeps the pinned test name but targets `PATCH /api/v1/auth/me` for the 403 `PASSWORD_CHANGE_REQUIRED` assertion, because `PATCH /api/v1/auth/change-password` is explicitly allowed via `@AllowPasswordChange()` per the spec and plan. `GET /api/v1/auth/me` still returns 200 for the same token.
- `auth.e2e-spec.ts` resets the demo accounts' password hashes/counters in `beforeAll` so repeated runs are idempotent.

## Verification Evidence

Failing tests first:

```text
cd backend
npx jest src/modules/auth -t "bloquea tras 5 intentos"
→ Test Suites: 3 failed, 3 total; Cannot find module './auth.service', './password-reset.util', './password-reset-cleanup.service'.
```

MySQL test database:

```text
mysql -h127.0.0.1 -P13308 -uroot -pdev -e "CREATE DATABASE IF NOT EXISTS quejas_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
→ quejas_test created (local MySQL compose container already running).

cd backend
DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test npx prisma migrate deploy
→ All migrations have been successfully applied.

DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test npx tsx prisma/seed.ts
→ Seed completado: tipos de queja y cuentas demo listos
```

Unit tests:

```text
cd backend
npx jest src/modules/auth src/modules/email src/common/guards
→ Test Suites: 6 passed, 6 total
→ Tests: 38 passed, 38 total

npx jest --silent
→ Test Suites: 16 passed, 16 total
→ Tests: 59 passed, 59 total
```

E2E tests:

```text
cd backend
DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/auth.e2e-spec.ts
→ Test Suites: 1 passed, 1 total
→ Tests: 7 passed, 7 total
```

E2E test names:

- `POST /api/v1/auth/login ciudadano con client app devuelve 200 y envelope`
- `token ausente, expirado o basura y cookie malformada responden 401 con envelope INVALID_CREDENTIALS`
- `login admin con client admin para ciudadano devuelve 403 "Solo personal autorizado"`
- `PATCH /auth/change-password obligatorio: ruta protegida devuelve 403 PASSWORD_CHANGE_REQUIRED y GET /auth/me funciona`
- `refresh rota y el token anterior devuelve 401`
- `dos refresh concurrentes con el mismo token: solo uno gana y el otro recibe 401 REFRESH_INVALID`
- `register + login + mi perfil`

Static checks:

```text
cd backend
npm run format
npm run lint
→ eslint "{src,scripts,test}/**/*.ts" --max-warnings=0: passed, no warnings.

npm run typecheck
→ tsc --noEmit -p tsconfig.json: passed, no diagnostics.

npm run build
→ nest build: passed.
```

## Concerns

- No functional concerns. `AppModule` remains the Task 1 stub until Task 9 as planned; `test-app.ts` temporarily imports `PrismaModule` and `AuthModule` alongside it.
- The pre-existing modified/untracked docs in `docs/superpowers/sdd/` belong to other tasks/agents and were not included in the Task 4 commit. This report file is untracked and not part of the commit.
