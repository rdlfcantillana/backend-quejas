# Tasks 3–4 report — Types, pure libs, API client, auth store and session bootstrap

**Status:** COMPLETE
**Branch:** `main`

## Commits

- `8cd9312` — `feat(admin): domain types and pure libs with node tests` (Task 3)
- `89c9ddf` — `feat(admin): api client with single-flight refresh, auth store and session bootstrap` (Task 4)

## Task 3 — Types and pure libs

### Files created

- `admin/src/types/index.ts`
- `admin/src/lib/apiError.ts`
- `admin/src/lib/roles.ts`
- `admin/src/lib/labels.ts`
- `admin/src/lib/validation.ts`
- `admin/src/lib/format.ts`
- `admin/src/lib/date.ts`
- `admin/test/apiError.test.mjs`
- `admin/test/labels.test.mjs`
- `admin/test/validation.test.mjs`
- `admin/test/format.test.mjs`

### Implementation notes

- All exported names and shapes match the plan's Produces list (`Role`, `EmployeeRole`, `ComplaintStatus`, `ApiResponse`, `PaginatedMeta`, auth/complaint/user interfaces and param types).
- `src/lib/*` and `src/types/index.ts` use only relative imports and erasable TypeScript syntax (no `enum`, no React, no `@/` alias), so `node --test` can import them with type stripping.
- `apiError.ts` implements the fixed message table, technical-message filter, fallback for 429/5xx/401/403/404/no-response, field errors, error code, and generic details extraction. It reads both the Axios envelope (`response.data`) and a direct `{ error: ... }` shape used by the contract test.
- `labels.ts` and `roles.ts` contain the exact Spanish labels/options, tone mapping, `homePathForRole`, and role predicates.
- `validation.ts` implements the password policy/checklist, 16-character CSPRNG initial password generator using `crypto.getRandomValues` with one character from every required class and shuffle, CI regex/validator, and email regex.
- `format.ts` and `date.ts` implement `truncate`, `fullName`, `initials`, `formatDate`, `formatDateTime`, and `toDateInputValue` with `es-MX` formatting.

### TDD evidence (Task 3)

1. Wrote the four test files first.
2. `cd admin && npm test` failed with `ERR_MODULE_NOT_FOUND` for `../src/lib/apiError.ts`, `format.ts`, `labels.ts`, and `validation.ts` (4 failed suites, 9 existing tests passing).
3. Implemented the 7 source files.
4. `cd admin && npm test` — 28 tests, 28 pass, 0 fail.
5. `cd admin && npx tsc -b --noEmit` — exit 0, no errors.
6. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`, no findings).
7. `cd admin && npm run build` — exit 0, Vite production build completed.

## Task 4 — API client, auth store and session bootstrap

### Files created

- `admin/src/api/client.ts`
- `admin/src/api/auth.ts`
- `admin/src/stores/auth.store.ts`
- `admin/src/lib/session.ts`
- `admin/test/session-contract.test.mjs`

### Implementation notes

- `apiClient` uses `baseURL: import.meta.env.VITE_API_URL || '/api/v1'`, JSON content type, and `withCredentials: true`; module augmentation adds `silentError?: boolean` to `AxiosRequestConfig`.
- Request interceptor sets `Authorization = \`Bearer ${token}\`` from `useAuthStore.getState().accessToken` (in-memory only).
- Response interceptor applies the fixed order: cancellation first; 401 refresh single-flight excluded for `login|refresh|forgot-password|verify-reset-code|reset-password`; one retry via `_retry`; refresh-failure clears session, emits the exact expired-session toast, redirects to `/login` unless already there; `/auth/(login|refresh)$` rejects silently; `silentError` rejects silently; `PASSWORD_CHANGE_REQUIRED` rejects silently; remaining errors emit `toast.error(getErrorMessage(error))`.
- `refreshAccessToken` posts to `${baseURL}/auth/refresh` with `{}` and `withCredentials: true`, reads only `accessToken` and `user` from `data.data`, calls `setAuth`/`setTokens`, clears `refreshPromise` in `finally`, and never reads, stores, or logs `refreshToken` (cookie is HttpOnly `ql_rt`).
- `auth.store.ts` persists only `user` under key `ql-auth` version 1; `accessToken`, `isAuthenticated`, `hasHydrated`, and `isBootstrapping` live outside persisted state. `logout()` calls `clearSession()` and `window.location.replace('/login')`.
- `auth.ts` exports named functions plus the `authApi` object, sends `client: 'admin'` on login, unwraps `res.data.data`, and uses `silentError: true` so form/dialog errors are handled inline without global toasts.
- `session.ts` implements idempotent `bootstrapSession()` using `bootstrapPromise`: if an access token exists it only clears bootstrapping; otherwise it calls `refreshAccessToken()` even without a persisted user, clears the session on failure, and always clears bootstrapping in `finally`. `startSessionKeepAlive()` runs a 10-minute interval that refreshes only when `isAuthenticated`.
- No `console.log/debug/info`, no token in `localStorage`, and no `refreshToken` stored or printed.

### TDD evidence (Task 4)

1. Wrote `admin/test/session-contract.test.mjs` first.
2. `cd admin && npm test` failed with `ENOENT` for `../src/api/client.ts`, `stores/auth.store.ts`, `lib/session.ts`, and `api/auth.ts` (4 failed suites).
3. Implemented the 4 modules.
4. `cd admin && npm test` — 32 tests, 32 pass, 0 fail.
5. `cd admin && npx tsc -b --noEmit` — exit 0, no errors.
6. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`, no findings).
7. `cd admin && npm run build` — exit 0, Vite production build completed.

## Verification summary

All required checks passed after each task:

- `cd admin && npm test` → 28/28 (Task 3), 32/32 (Task 4)
- `cd admin && npx tsc -b --noEmit` → clean
- `cd admin && npm run lint` → clean
- `cd admin && npm run build` → success

## Concerns

- The Task 4 tests are source-contract checks only; interceptor refresh/retry/logout behavior was not exercised against a live backend in this task (no backend integration was requested by Tasks 3–4).
- The pre-existing non-blocking Vite warning about `__dirname` in `vite.config.ts` (from Task 1) remains unchanged.
- `api/auth.ts` sets `silentError: true` on all auth calls so login, recovery, profile, and password-change flows handle errors inline and public recovery routes never emit global toasts, matching the global constraint.
