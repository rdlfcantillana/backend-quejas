# Backend Task 6 Report — Tipos de queja + núcleo de complaints

**Status:** COMPLETE
**Commit:** `b340d73` — `feat(complaints): add complaint types, citizen complaint creation, scoped lists, stats and detail`
**Date:** 2026-12-30

## Scope implemented

- `ComplaintTypesService` / `ComplaintTypesController` under `/api/v1/complaints/types`:
  - `GET` available to every authenticated role; active types only except `ADMIN` with `includeInactive=true`.
  - `POST` / `PATCH /:id` / `DELETE /:id` restricted to `ADMIN`.
  - Trimmed names, duplicate check with `P2002` fallback to 409 `Ya existe un tipo de queja con ese nombre`.
  - 404 `Tipo de queja no encontrado`; 409 `El tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.` when complaints reference the type.
- `ComplaintsService` / `ComplaintsController`:
  - `POST /complaints` (`CIUDADANO`) validates active type, creates with `status: PENDIENTE`, stores description verbatim.
  - `GET /complaints/mine` and `GET /complaints/mine/responses` (`CIUDADANO`), own complaints/responses only, paginated.
  - `GET /complaints` (`SUPPORT`, `ADMIN`) with filters `status`, `typeId`, `assignedToId`, `q` escaped via `escapeLike`, `from`, `to`; invalid range returns 400; `responsesCount` from `_count.responses`; whitelisted sort.
  - `GET /complaints/assigned` (`SE`) scoped to authenticated `assignedToId`.
  - `GET /complaints/stats` (`SUPPORT`, `ADMIN`, `SE`) returns `total`, `porEstado`, `sinAsignar`, `ultimas7Dias`; `SE` base filter scoped to `assignedToId: user.id`.
  - `GET /complaints/:id` all authenticated roles with service-level scoping: `CIUDADANO` owner only, `SE` assigned only, `ADMIN`/`SUPPORT` unrestricted; `ADMIN`/`SUPPORT` see full detail with `responses` ordered `createdAt asc`.
  - Shared explicit Prisma selects and mappers guarantee no `passwordHash`, flat `typeId`/`type_id`, or internal fields leak in list/detail responses.
- DTOs in `complaints.dto.ts` and `complaint-types.dto.ts` with class-validator/class-transformer constraints matching the plan.
- Types in `complaints.types.ts` (plus `ComplaintTypeItem` re-exported from `complaint-types.service.ts`).
- `ComplaintsModule` registers `ComplaintTypesController` before `ComplaintsController`, and controllers use `JwtAuthGuard`, `RolesGuard` and `PasswordChangeGuard`.
- `backend/test/test-app.ts` imports `ComplaintsModule` so e2e tests can mount the new routes.

## Tests written (TDD)

Unit specs:

- `backend/src/modules/complaints/complaints.dto.spec.ts`
  - Rejects 9-char description, non-UUID typeId and out-of-range latitude.
  - Accepts 2000-char description with emoji/accents.
  - Rejects `page=0`, `limit=101`, invalid `from`, unknown `status` and unknown `sort`.
- `backend/src/modules/complaints/complaint-types.service.spec.ts`
  - Non-admin `list` returns active only even with `includeInactive=true`.
  - Admin `list` with `includeInactive=true` includes inactive.
  - Duplicate create returns 409 with pinned message.
  - Remove with associated complaints returns 409 with pinned message.
  - Update/remove unknown id returns 404 with pinned message.
- `backend/src/modules/complaints/complaints.service.spec.ts`
  - Create validates active type and returns 400 pinned message.
  - Create is `PENDIENTE` without `deletedAt`/`assignedToId`.
  - `findMine` filters owner/deletedAt and orders `createdAt desc`.
  - `findMyResponses` filters own complaints and maps `complaint.type` + `createdBy`.
  - `findAll` includes `responsesCount`, filters all fields, applies `escapeLike`, date range and whitelist order.
  - `findAll` escapes `%` and `_` as literals (`50\%\_a`).
  - `findAll` rejects inverted date range with 400.
  - `findAssigned` filters authenticated `assignedToId`.
  - `getStats` counts total, `porEstado`, `sinAsignar`, `ultimas7Dias`.
  - `getStats` for `SE` scopes counts to assigned complaints.
  - `findOne` hides foreign complaint from citizen and unassigned complaint from SE (404).
  - `findOne` gives ADMIN/SUPPORT full detail with responses.
  - `findOne` soft-deleted complaint returns 404.
  - Mapper never returns `passwordHash` or flat `typeId`/`type_id` fields.

E2E spec `backend/test/complaints.e2e-spec.ts`:

- Citizen creates 2000-char unicode complaint and sees it in `/complaints/mine` with type/status.
- Inactive or nonexistent `typeId` returns 400 `VALIDATION_ERROR`.
- `GET /complaints?q=%` matches literal `%` only.
- `GET /complaints` forbidden for citizen; `/complaints/types` returns active types for every role and admin `includeInactive=true` includes inactive.
- Admin creates type, deactivates it, then delete with associated complaint returns 409 pinned message.
- `GET /complaints/stats` as SE counts only assigned complaints.
- Invalid pagination/filter query returns 400 `VALIDATION_ERROR` with `fields[]`.

## TDD evidence

1. Red run: `npx jest src/modules/complaints -t "ListComplaintsQueryDto rechaza"`
   - Result: FAIL, `Cannot find module './complaints.dto'`, `./complaints.service`, `./complaint-types.service` (expected pre-implementation failure).
2. Green run: `npx jest src/modules/complaints`
   - Result: `Test Suites: 3 passed, 3 total`, `Tests: 23 passed, 23 total`.
3. E2E: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/complaints.e2e-spec.ts`
   - Result: `Test Suites: 1 passed, 1 total`, `Tests: 7 passed, 7 total`.

## Verification commands

- `npm run typecheck` → PASS (no output).
- `npm run lint` → PASS (no errors/warnings).
- `npx jest src/modules/complaints` → 3 suites, 23 tests passed.
- `npx jest` (full unit suite) → 21 suites, 99 tests passed.
- `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/complaints.e2e-spec.ts` → 1 suite, 7 tests passed.
- Full e2e run against `quejas_test` with auth throttle overrides set to `1000` → 3 suites, 20 tests passed.

## Concerns / notes

- Controllers include `PasswordChangeGuard` in their guard list, matching the existing `UsersController` pattern and the global chain planned for Task 9; the Task 6 text mentioned `JwtAuthGuard` and `RolesGuard` only, so this is an intentional consistency hardening.
- `test/test-app.ts` was updated to import `ComplaintsModule`; this file was not listed in Task 6 files but is required for the e2e spec to resolve complaints routes.
- Per plan literal formula, `sinAsignar` for an `SE` uses `{ ...base, assignedToId: null }`, which overrides the SE `assignedToId` filter; total and `porEstado` remain scoped to the SE's assigned complaints.
