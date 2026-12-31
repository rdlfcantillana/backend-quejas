# Expo Task 4 Report — Capa API y errores normalizados

**Status:** Completed
**Repo:** /Users/rodolfocantillana/proyectos/complaints-line (branch main)
**App dir:** complaints-line/
**Commit:** e85708f2361bde2e972751aa03d8532230ddea9e

## Files

Created:
- complaints-line/src/lib/apiError.js
- complaints-line/src/api/client.js
- complaints-line/src/api/auth.js
- complaints-line/src/api/complaints.js
- complaints-line/test/apiError.test.mjs

Deleted:
- complaints-line/src/api/auth.jsx
- complaints-line/src/api/ciudadanoApi.jsx

## TDD sequence

1. Wrote test/apiError.test.mjs first.
2. Ran `npm test` in complaints-line/: failed with `ERR_MODULE_NOT_FOUND` for `src/lib/apiError.js` as expected (remaining existing tests passed).
3. Implemented apiError, client, auth posts, complaints endpoints; removed old API modules.
4. Ran `npm test`: 31 tests, 31 pass, 0 fail (status, format, validation, apiError).
5. Syntax checked api/lib modules with `node --check`; all OK.
6. Committed with the exact message from the plan.

## Verification results

- `npm test`: 31 pass, 0 fail.
- `grep -rn "Bearer \${" src`: no output.
- `grep -rn "console.log" src/api src/lib`: no output.
- `grep -rn "console.error" src/api src/lib`: no output.
- `grep -rn "railway.app" src`: only `src/api/client.js:6` (fallback).
- `test ! -f src/api/auth.jsx && test ! -f src/api/ciudadanoApi.jsx && echo ok`: `ok`.
- `grep -n "client: 'app'" src/api/auth.js`: present (`client: 'app'` in login body).
- `node --check` for client.js, auth.js, complaints.js, apiError.js: OK.
- `grep -rn "localhost\|/api/user\|/api/ciudadano" src`: four matches remain in stale screens/components that still import the deleted `ciudadanoApi` module:
  - src/screens/HomeScreen.jsx:3 (`../api/ciudadanoApi`)
  - src/screens/FeedbackScreen.jsx:3 (`../api/ciudadanoApi`)
  - src/screens/ResponsesScreen.jsx:3 (`../api/ciudadanoApi`)
  - src/components/ComplaintFormModal.jsx:8 (`../api/ciudadanoApi`)

## Concerns

- The grep check at line 239 of the plan expects no output, but stale screens/components still mention `/api/ciudadano` via `../api/ciudadanoApi` imports. Those files are outside Task 4 scope and are rewritten/deleted by Tasks 6, 8, 9 and 10 (plan Notes say Tasks 4–10 leave an intentionally red intermediate bundle until Task 10). No screen files were modified to keep subsequent tasks intact. This grep should pass once Tasks 6–10 are done.
- No runtime test was added for axios interceptors (refresh single-flight and 401 retry) because pure tests only cover src/lib modules without axios. Interceptor behavior was implemented per plan and syntax-checked, and should be exercised in Task 5 / Task 11 flow checks.
