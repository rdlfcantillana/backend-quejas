# Backend Tasks 11–12 report

## Status

DONE — Task 11 implemented and committed; Task 12 verification commands all passed without code changes.

## Commits

- `086462b` — `chore: add docker runtime, README, root env example and remove legacy express frontend`
- `f6776cf` — `chore(api): final verification of typecheck, lint, unit, e2e and prisma migrate diff` (empty verification commit with evidence in body)

## Task 11 deliverables

- `backend/Dockerfile`: multi-stage `base`, `deps`, `builder`, `runner` on `node:22-alpine` with `openssl`; builds/asserts `dist/generated/client.js` and `dist/src/main.js`; runtime installs prod deps with `npm ci --omit=dev --ignore-scripts`, adds `prisma@7.10.1`, rebuilds `@prisma/engines`, runs as `node`, `EXPOSE 4000`, healthcheck against `/api/v1/health`, entrypoint plus `node dist/src/main`.
- `backend/docker-entrypoint.sh`: executable; conditionally runs `./node_modules/.bin/prisma migrate deploy --schema=./prisma/schema.prisma` only when `RUN_MIGRATIONS=true`, then `exec "$@"`.
- `backend/.dockerignore`: `node_modules`, `dist`, `generated`, `coverage`, `.env`.
- `.env.example` at repo root with compose/API placeholders from the plan, no real secrets.
- `.gitignore` at repo root updated with requested patterns while keeping `/.env`.
- `README.md` at repo root with description, folder architecture, requirements, local startup, seed credentials (4 accounts and 6 complaint types), verification commands, Mongo → MySQL migration, Railway deployment notes and Mailpit instructions.
- Legacy Express/frontend files removed exactly as listed (`server.js`, `socket.js`, `App.jsx`, `main.jsx`, `index.html`, root `package.json`, root `package-lock.json`, `components/`, `Controller/`, `Database/`, `Pages/`, `routes/`, `services/`). `git ls-files` confirmed no additional legacy files outside the requested list.

`docker build -t backend-quejas-api ./backend` succeeded.

## Task 12 verification results

All commands executed from `backend/` unless noted otherwise.

| Check | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no warnings/errors |
| `npx jest --silent` | 25 suites passed, 134 tests passed |
| Prisma migrate deploy on `quejas_test` | no pending migrations |
| E2E on `quejas_test` with required env overrides | 7 suites passed, 36 tests passed |
| `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code` | exit 0, only `-- This is an empty migration.` |
| `npm run build` | exit 0 |

## Manual smoke

Production build started against `quejas` with seed applied:

- `GET /api/v1/health` → `200`, `success: true`, `data.database: "connected"`.
- `POST /api/v1/auth/login` → `200` for `admin@quejas.local` (`ADMIN`, `client: admin`), `soporte@quejas.local` (`SUPPORT`, `client: admin`), `se@quejas.local` (`SE`, `client: admin`) and `ciudadano@quejas.local` (`CIUDADANO`, `client: app`), each with tokens.
- `GET /api/v1/auth/me` with admin token → `200` envelope with profile and role; no `passwordHash` property in the response.

## Concerns

- Host port 4000 is currently bound by `com.docker.backend` (Docker Desktop service) on this machine, so the smoke server could not bind to 4000 and was run with `PORT=4010` using the same production build. This is an environment conflict, not an application defect.
- The plan's literal smoke check `.../auth/me | grep -i password` matches the legitimate `mustChangePassword` boolean field required by the spec. The response does not contain `passwordHash`; verified by inspecting the JSON.
- Docker build emits npm audit vulnerability summaries (23 in deps stage, 4 in runtime prod stage) but succeeds. No lockfile or dependency changes were made in this task.
- Pre-existing uncommitted changes under `docs/superpowers/sdd/` (modified `backend.md`, `expo.md` and prior task reports) were left untouched and not included in the Task 11/12 commits.
