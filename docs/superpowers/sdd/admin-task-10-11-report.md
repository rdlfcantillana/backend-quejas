# Tasks 10–11 report — DashboardPage and ComplaintsPage + filter/assignment flow

**Status:** COMPLETE
**Branch:** `main`

## Commits

- `94bcd1e` — `feat(admin): dashboard with stats and latest complaints` (Task 10 + controller rulings)
- `228ca97` — `feat(admin): complaints inbox and my-complaints with filters, assign modal and row actions` (Task 11)

## Task 10 — DashboardPage

### Files created / modified

- Created: `admin/src/api/complaints.ts`
- Created: `admin/src/pages/dashboard/DashboardPage.tsx`
- Created: `admin/test/dashboard.test.mjs`
- Modified: `admin/src/App.tsx` (real lazy `DashboardPage` replaces stub)
- Modified: `admin/src/components/layout/nav-config.ts` (controller ruling 1: SE nav now includes Dashboard)
- Modified: `admin/vite.config.ts` (controller ruling 2: dev proxy target `http://localhost:4010`)
- Modified: `admin/test/scaffold.test.mjs` (proxy assertion updated to port 4010)

### Implementation notes

- `api/complaints.ts` implements all declared complaint endpoints and unwraps the success envelope (`data.data` and `meta`):
  `getComplaintStats` (`GET /complaints/stats`), `listComplaints` (`GET /complaints`),
  `listAssignedComplaints` (`GET /complaints/assigned`), `getComplaintTypes(includeInactive = false)`
  (`GET /complaints/types` adding `?includeInactive=true` only when true), `createComplaintType`,
  `updateComplaintType`, `deleteComplaintType`, `getComplaint`, `assignComplaint` (`PATCH /complaints/:id/assign`),
  `unassignComplaint` (`PATCH /complaints/:id/unassign`, no body), `updateComplaintStatus`
  (`PATCH /complaints/:id/status`), `addComplaintResponse` (`POST /complaints/:id/responses`),
  `deleteComplaint`. `assignComplaint` and `updateComplaintStatus` accept an optional `{ silentError }` flag.
- `DashboardPage` queries `['complaints','stats']` and `['complaints','latest',role]` with `refetchInterval: 30_000`.
  ADMIN/SUPPORT use `listComplaints({ page: 1, limit: 5, sort: 'createdAt', order: 'desc' })`; SE uses
  `listAssignedComplaints(...)` and never calls `GET /complaints`.
- Five `StatCard`s: Total (with `Últimos 7 días: N` hint), Pendientes (amber), En proceso (cyan),
  Realizadas (primary), and Sin asignar (rose, `/complaints`) for ADMIN/SUPPORT or Mis asignadas
  (rose, `/my-complaints`, `stats.total`) for SE. Grid uses `grid-fluid` plus explicit responsive columns
  (1 at 360, 2 at 768, up to 5 at 1280). No chart libraries imported.
- Latest complaints list renders type, status Badge, `fullName(createdBy)` and `formatDate(createdAt)` with
  `link /complaints/:id`; states cover loading (`StatCard isLoading` + `LoadingState`), error (`ErrorState`
  with retry/refetch), and empty (`EmptyState` title "Aún no hay quejas").
- `nav-config.ts` SE sections: `Dashboard`, `Mis quejas`, `Mi perfil`; SE home remains `/my-complaints`.

### TDD and verification (Task 10)

1. Created `admin/test/dashboard.test.mjs` first; initial run failed as expected.
2. `cd admin && npm test` — 74 tests, 74 pass, 0 fail (after implementation, before Task 11 tests).
3. `cd admin && npx tsc -b --noEmit` — exit 0.
4. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`).
5. `cd admin && npm run build` — exit 0, Vite build succeeded.
6. Playwright (dev server on 5199 because 5173 is occupied by unrelated `nx-ads-frontend`; backend local on 4010):
   - Admin `admin@quejas.local` → `/dashboard`: 5 stat cards rendered (`Total`, `Pendientes`, `En proceso`,
     `Realizadas`, `Sin asignar`) plus "Últimas quejas" list.
   - SE `se@quejas.local` → lands on `/my-complaints`; sidebar nav shows `Dashboard`, `Mis quejas`,
     `Mi perfil`; no `/complaints` request observed.

## Task 11 — ComplaintsPage and AssignModal

### Files created / modified

- Created: `admin/src/pages/complaints/ComplaintsPage.tsx`
- Created: `admin/src/components/complaints/AssignModal.tsx`
- Created: `admin/src/api/users.ts` (`getSeWorkload` → `GET /users/se/workload`)
- Created: `admin/test/complaints-page.test.mjs`
- Modified: `admin/src/App.tsx` (real lazy `ComplaintsPage` replaces stub; `/complaints` mode `all`, `/my-complaints` mode `assigned`)

### Implementation notes

- `ComplaintsPage { mode: 'all' | 'assigned' }`:
  - `mode="all"` (ADMIN/SUPPORT): uses `listComplaints`, search `q` debounced 250 ms (`Buscar por descripción`),
    status select (`Todos los estados` + 3), type select from `getComplaintTypes(true)`, assignee select from
    `getSeWorkload()` initialized from `useSearchParams().get('assignedToId')`. Quick chips `Todas`,
    `Pendientes`, `En proceso`, `Realizadas` with counts from `getComplaintStats`; chips set `status` and the
    select reflects it. Changing any filter resets page to 1.
  - `mode="assigned"` (SE): uses `listAssignedComplaints`, filters `q` and `status` only; no chips and no
    management actions.
  - Query key `['complaints','list',mode,params]`, `refetchInterval: 30_000`, `placeholderData: keepPreviousData`.
    Handles page overrun after filtering by moving to the last valid page.
  - Desktop (`hidden md:block`) table: Descripción (`truncate(description, 60)`), Tipo, Ciudadano, Estado Badge,
    Asignado a (`fullName` or `Sin asignar`), Fecha, Acciones. Mobile (`md:hidden`) cards with Badge, type,
    description, citizen, date, `RowActionsMenu`, and a ≥44 px "Ver" button; cards are not clickable.
  - Row actions: `Ver` → `/complaints/:id`; `Asignar` (mode all, disabled when `REALIZADO`); `Desasignar`
    (mode all, only when assigned and `canUnassign(status)`) via `ConfirmModal tone="primary"` with the exact copy;
    `Eliminar` (ADMIN only) via `ConfirmModal tone="danger"` with the exact copy. Toasts `Queja desasignada` and
    `Queja eliminada`; mutations invalidate `['complaints']`; errors go through the global interceptor without extra toast.
  - `Pagination` limit 20 with `Mostrando X–Y de Z quejas`.
- `AssignModal`: fresh mounted body per open, loads `getSeWorkload()`, selectable radio list showing name and
  `Pendientes: N · En proceso: M · Abiertas: X`; empty state `No hay agentes SE activos.`; "Asignar" button with
  loading; calls `assignComplaint(id, assignedToId, { silentError: true })`; inline error via `getErrorMessage`;
  success toast `Queja asignada`, invalidates `['complaints']`, closes.
- Test `complaints-page.test.mjs` checks `buildComplaintsQuery({ assignedToId: 'abc' }) === '?assignedToId=abc'`,
  source contracts for `ComplaintsPage.tsx`, `api/users.ts`, and `api/complaints.ts`.

### TDD and verification (Task 11)

1. Created `admin/test/complaints-page.test.mjs` first; initial run failed as expected.
2. `cd admin && npm test` — 78 tests, 78 pass, 0 fail.
3. `cd admin && npx tsc -b --noEmit` — exit 0.
4. `cd admin && npm run lint` — exit 0 (fixed a `react/set-state-in-effect` warning by remounting the modal body).
5. `cd admin && npm run build` — exit 0.
6. Playwright checks (admin, `/complaints`, server on 5199 with proxy to 4010):
   - Table lists quejas; after typing `Bache` in search, `performance` showed exactly one request
     `GET /api/v1/complaints?page=1&limit=20&q=Bache` after the 250 ms debounce.
   - Clicking chip `Pendientes` set the status select to `PENDIENTE` and requested `status=PENDIENTE`.
   - Assign flow: row actions → `Asignar` → modal radio `Agente SE` → `Asignar` → toast `Queja asignada`,
     modal closed, "Asignado a" cell shows `Agente SE`.
   - Unassign flow: row actions → `Desasignar` → confirm modal copy exact → `Desasignar` → toast
     `Queja desasignada`, cell shows `Sin asignar`.
   - Delete flow: created a temporary complaint via API, loaded `/complaints` (2 rows), row actions →
     `Eliminar` → confirm modal copy exact → `Eliminar` → toast `Queja eliminada`, temporary row gone.
   - `browser_resize 360×800`: `documentElement.scrollWidth === 360 === innerWidth`, desktop table hidden,
     mobile card visible.
   - SE `/my-complaints`: only `GET /api/v1/complaints/assigned?...` was called; only own assigned complaint
     shown even after creating another unassigned complaint; no filter chips; row actions menu contains only `Ver`.
   - Database state restored after checks: temporary complaints deleted and the existing complaint left
     unassigned as originally seeded (1 complaint total).
7. `impeccable detect` on the three new UI files: exit 0, 3 files scanned with regex matching only (no findings).

## Notes / concerns

- Controller ruling 1 (SE nav includes Dashboard) and ruling 2 (Vite proxy target `http://localhost:4010`,
  with its scaffold test updated) are included in commit `94bcd1e`.
- Port 5173 was occupied by an unrelated `nx-ads-frontend` Vite process; browser verification used port 5199
  against the admin dev server, with the backend local API on port 4010. The proxy target in `vite.config.ts`
  is still `http://localhost:4010` as ruled.
- Local backend/Vite processes started for verification were stopped after checks.
