# Backend Task 3 Report

**Task:** Infraestructura común (pipe, filtro, interceptor, guards, utils)
**Status:** COMPLETED
**Commit:** `fcb838848526d7b32fb0cbd823490a0e2ab122b5` — `feat(common): add validation pipe, error filter, envelope interceptor and guards`
**Branch:** `main`

## Files Created

- `backend/src/common/exceptions/error-codes.ts`
- `backend/src/common/exceptions/app.exception.ts`
- `backend/src/common/exceptions/validation.exception.ts`
- `backend/src/common/exceptions/index.ts`
- `backend/src/common/decorators/public.decorator.ts`
- `backend/src/common/decorators/roles.decorator.ts`
- `backend/src/common/decorators/current-user.decorator.ts`
- `backend/src/common/decorators/allow-password-change.decorator.ts`
- `backend/src/common/guards/jwt-auth.guard.ts`
- `backend/src/common/guards/roles.guard.ts`
- `backend/src/common/guards/password-change.guard.ts`
- `backend/src/common/pipes/validation.pipe.ts`
- `backend/src/common/filters/all-exceptions.filter.ts`
- `backend/src/common/interceptors/transform.interceptor.ts`
- `backend/src/common/dto/pagination.dto.ts`
- `backend/src/common/security/password-policy.ts`
- `backend/src/common/security/rate-limit.ts`
- `backend/src/common/utils/token.util.ts`
- `backend/src/common/utils/env.util.ts`
- `backend/src/common/utils/trust-proxy.util.ts`
- `backend/src/common/utils/sanitize.util.ts`
- `backend/src/common/utils/like.util.ts`
- Tests:
  - `backend/src/common/security/password-policy.spec.ts`
  - `backend/src/common/utils/sanitize.util.spec.ts`
  - `backend/src/common/pipes/validation.pipe.spec.ts`
  - `backend/src/common/filters/all-exceptions.filter.spec.ts`
  - `backend/src/common/utils/trust-proxy.util.spec.ts`
  - `backend/src/common/utils/env.util.spec.ts`
  - `backend/src/common/utils/like.util.spec.ts`
  - `backend/src/common/dto/pagination.dto.spec.ts`

## Implementation Notes

- `ErrorCode` includes every generic, DB, auth and domain code pinned by the plan: `VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED`, `REFRESH_INVALID`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `DATABASE_DUPLICATE`, `DATABASE_NOT_FOUND`, `DATABASE_CONSTRAINT`, `INTERNAL_ERROR`, `PASSWORD_CHANGE_REQUIRED`, `USER_HAS_OPEN_COMPLAINTS`, `ACCOUNT_DISABLED`, `ACCOUNT_LOCKED`, `INVALID_RESET_CODE`.
- `AppException` stores `code` and `details?: Record<string, unknown>`; `ValidationException` extends it with HTTP 400 and `fields`.
- `Role` is the literal union `'ADMIN' | 'SUPPORT' | 'SE' | 'CIUDADANO'`; `Roles`, `Public`, `AllowPasswordChange`, `CurrentUser`, `AuthenticatedUser` and `AuthenticatedRequest` match the pinned signatures.
- `JwtAuthGuard` skips `@Public` routes and normalizes any missing/invalid/expired token error into `UnauthorizedException('Token inválido o expirado')`; it never propagates raw passport-jwt errors. The exception filter maps that 401 to `INVALID_CREDENTIALS`.
- `RolesGuard` skips public routes, allows routes without `@Roles`, and throws `ForbiddenException('No tienes permiso para acceder a este recurso')` on a role mismatch.
- `PasswordChangeGuard` skips public routes and `@AllowPasswordChange()` handlers; a user with `mustChangePassword` gets 403 `PASSWORD_CHANGE_REQUIRED` with message `Debes cambiar tu contraseña antes de continuar`.
- `createValidationPipe()` copies the Vetia Spanish constraint message and field-code table, adding mappings for `isIn`, `isISO8601` and `isUUID`; it throws `ValidationException('Error de validación', fields)`.
- `AllExceptionsFilter` builds the failure envelope, maps Prisma `P2002`/`P2025`/`P2003` without exposing Prisma messages, maps throttler 429 to `RATE_LIMITED` with `IP_RATE_LIMIT_MESSAGE`, maps 400/401/403/404/409/429 to their codes, and hides generic internal messages when `NODE_ENV=production`.
- `TransformInterceptor` skips `StreamableFile`, passes through payloads that already carry `success`, and otherwise wraps with `{ success: true, message: 'Operación realizada correctamente', data?, meta? }` after `sanitizeResponse`.
- `PaginationDto` defaults `page=1`, `limit=20`, `order='desc'` per Global Constraints; rejects `page<1`, `limit<1`, `limit>100`, unknown `sort` (whitelist `createdAt`/`updatedAt`) and invalid `order`. `Paginated<T>`, `PaginatedMeta` and `paginatedMeta` are exported.
- `PASSWORD_POLICY`, `PASSWORD_POLICY_MESSAGE`, `IP_RATE_LIMIT_MESSAGE`, `hashToken` (sha256 hex), `requireJwtSecret`, `parseTrustProxy`, `sanitizeResponse`, `escapeLike` implemented as specified.

## Verification Evidence

Failing tests first (before implementation):

```text
npx jest src/common -t "password-policy"
npx jest src/common/filters/all-exceptions.filter.spec.ts
→ Test Suites: 8 failed / 1 failed; Cannot find module for each implementation file.
```

After implementation:

```text
cd backend
npx jest src/common --silent
→ Test Suites: 8 passed, 8 total
→ Tests:       18 passed, 18 total
```

Full unit suite:

```text
cd backend
npx jest --silent
→ Test Suites: 10 passed, 10 total
→ Tests:       21 passed, 21 total
```

Static and build checks:

```text
cd backend
npm run typecheck
→ tsc --noEmit -p tsconfig.json: passed, no diagnostics.

npm run lint
→ eslint "{src,scripts,test}/**/*.ts" --max-warnings=0: passed, no warnings.

npm run build
→ nest build: passed.
```

The Nest ERROR log lines printed by `AllExceptionsFilter` during the tests are expected output of the Prisma `P2002` and production generic-error test cases (the filter intentionally logs internal details server-side while hiding them from the HTTP response).

## Concerns

- None functional. The working tree has unrelated pre-existing modified/untracked docs from other tasks/agents; they were not touched. This report file is untracked and not part of the Task 3 commit.
