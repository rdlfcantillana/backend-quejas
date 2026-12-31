# Backend Task 2 Report

**Task:** Prisma schema, migración inicial, config y seed
**Status:** COMPLETED
**Commit:** `96fa9a44f6c49ddaf07f9437fa98eb51bd046d3a` — `feat(prisma): add complaints schema, initial migration and idempotent seed`
**Branch:** `main`

## Files Created / Modified

- `backend/prisma/schema.prisma` (replaced Task 1 stub with full data model)
- `backend/prisma.config.ts`
- `backend/prisma/migrations/20261231024828_init/migration.sql`
- `backend/prisma/migrations/migration_lock.toml`
- `backend/prisma/seed.ts`
- `backend/src/config/prisma-adapter.ts`
- `backend/src/config/prisma-adapter.spec.ts`
- `backend/src/config/prisma.service.ts`
- `backend/src/config/prisma.module.ts`

## Implementation Details

### Prisma Schema

Implemented the specified models and enums verbatim:

- Enums: `Role` (`ADMIN`, `SUPPORT`, `SE`, `CIUDADANO`), `ComplaintStatus` (`PENDIENTE`, `EN_PROCESO`, `REALIZADO`).
- Models: `User`, `RefreshToken`, `PasswordReset`, `ComplaintType`, `Complaint`, `ComplaintResponse`, `Notification`, `AuditLog`.
- Generator `prisma-client` with `output = "../generated"` and `moduleFormat = "cjs"`, MySQL datasource.
- Relations, indexes, cascade deletes, and `@@map` / `@@index` names match the plan exactly.

### Prisma Config and Adapter

- `backend/prisma.config.ts` uses `import 'dotenv/config'`, `defineConfig`, schema path, migration path, seed command `tsx prisma/seed.ts`, and `process.env.DATABASE_URL`.
- `createPrismaAdapter(databaseUrl?: string)` parses host, port (default 3306), user, password and database from the MySQL URL, enables `allowPublicKeyRetrieval: true`, and throws `DATABASE_URL no está definida` when no URL is available.
- `PrismaService` extends the generated `PrismaClient`, connects on module init and disconnects on destroy.
- `PrismaModule` is `@Global()` and exports `PrismaService`.

### Seed

Idempotent upsert-based seed:

- 6 complaint types: `Alumbrado`, `Aseo y basura`, `Vías y aceras`, `Agua`, `Ruidos`, `Otros`.
- 4 demo accounts with bcrypt cost 12 and `mustChangePassword: false`:
  - `admin@quejas.local` / `ADMIN`
  - `soporte@quejas.local` / `SUPPORT`
  - `se@quejas.local` / `SE`
  - `ciudadano@quejas.local` / `CIUDADANO`

## Verification Evidence

### Docker MySQL

`docker compose up -d db` started `backend-quejas-db-1` (`mysql:8.0`, port `13308`), health became `healthy`.

### Prisma Generate and Migration

Command:

```bash
cd backend
DATABASE_URL='mysql://root:dev@127.0.0.1:13308/quejas' npx prisma generate
DATABASE_URL='mysql://root:dev@127.0.0.1:13308/quejas' npx prisma migrate dev --name init
```

Result:

- `Generated Prisma Client (7.10.1) to ./generated in 37ms`
- Applied migration `20261231024828_init`
- Database synced with schema

### Seed (run twice for idempotency)

Command:

```bash
cd backend
DATABASE_URL='mysql://root:dev@127.0.0.1:13308/quejas' npx prisma db seed
DATABASE_URL='mysql://root:dev@127.0.0.1:13308/quejas' npx prisma db seed
```

Both runs exited 0 with:

```text
Seed completado: tipos de queja y cuentas demo listos
The seed command has been executed.
```

Database verification:

```text
complaint_types = 6
admin@quejas.local      ADMIN       mustChangePassword=0
ciudadano@quejas.local  CIUDADANO   mustChangePassword=0
se@quejas.local         SE          mustChangePassword=0
soporte@quejas.local    SUPPORT     mustChangePassword=0
20261231024828_init     applied=1
```

### Unit Test

Command: `cd backend && npx jest src/config/prisma-adapter.spec.ts`

Result:

```text
Test Suites: 1 passed, 1 total
Tests:       2 passed, 2 total
```

### Typecheck, Lint and Build

Commands: `cd backend && npm run typecheck && npm run lint && npm run build`

Result:

- `tsc --noEmit -p tsconfig.json`: passed with no diagnostics.
- `eslint "{src,scripts,test}/**/*.ts" --max-warnings=0`: passed with no warnings.
- `nest build`: passed.

## Concerns

- None functional. `prisma migrate dev` generated the migration timestamp `20261231024828_init`; `generated/` and `dist/` remain gitignored as intended.
- The working tree contained unrelated pre-existing modifications from other tasks/agents (`docs/superpowers/sdd/backend.md`, `docs/superpowers/sdd/expo.md`, `docs/superpowers/sdd/expo-task-4-report.md`); they were not touched or committed.
