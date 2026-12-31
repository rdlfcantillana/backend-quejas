# API NestJS — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the legacy Express/Mongo backend of `backend-quejas` with a NestJS 11 + Prisma 7 + MySQL 8 API under `backend/` implementing every endpoint of the citizen-complaints platform spec: auth with refresh rotation and reset-by-code, role-scoped complaints workflow, notifications, audit log, health check, tests, seed, Docker deploy and a Mongo→MySQL migration script.

**Architecture:** NestJS modular monolith (`auth`, `email`, `users`, `complaints`, `notifications`, `audit`, `health`) on Prisma 7 with the MariaDB driver adapter; global ValidationPipe, AllExceptionsFilter, TransformInterceptor envelope and guard chain Throttler → JwtAuth → Roles → PasswordChange. Engineering conventions come from the Vetia reference (`/Users/rodolfocantillana/proyectos/veterinaria/backend`); its domain is not copied.

**Tech Stack:** Node 22, TypeScript 5.7, NestJS 11, Prisma 7 (`@prisma/adapter-mariadb`, generator `prisma-client` output `../generated`), MySQL 8, bcryptjs, class-validator/class-transformer, passport-jwt, @nestjs/throttler, @nestjs/schedule, @nestjs/swagger, nodemailer, pino-http, helmet, compression, cookie-parser, mongodb (migration script), jest + ts-jest + supertest, docker-compose (MySQL 8 on 13308, Mailpit under profile `mail`).

**Spec:** ../../specs/2026-12-30-plataforma-quejas-design.md

## Global Constraints

- Global prefix `api/v1`; Swagger only at `/api/docs` when `NODE_ENV !== 'production'`.
- Success envelope `{ success: true, message, data?, meta? }`; error envelope `{ success: false, message, error: { code, timestamp, requestId, details?, fields?: [{ field, message, code }] } }`.
- Error codes enum: `VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED`, `REFRESH_INVALID`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `DATABASE_DUPLICATE`, `DATABASE_NOT_FOUND`, `DATABASE_CONSTRAINT`, `INTERNAL_ERROR`, plus domain codes `PASSWORD_CHANGE_REQUIRED`, `USER_HAS_OPEN_COMPLAINTS`, `ACCOUNT_DISABLED`, `ACCOUNT_LOCKED`, `INVALID_RESET_CODE`.
- Pagination query `page` (int ≥ 1, default 1), `limit` (int 1..100, default 20), `sort`, `order` (`asc` | `desc`, default `desc`); meta `{ page, limit, total, totalPages }`.
- bcryptjs 12 rounds. Password policy regex `^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,}$` and message `La contraseña debe tener al menos 8 caracteres e incluir mayúscula, minúscula, número y símbolo`.
- Access JWT TTL 15m, payload `{ sub, role }`, secret from `JWT_SECRET` (required, ≥ 32 chars, rejected if equal to `change-this-in-production`). Refresh token: opaque UUID stored as sha256 in `refresh_tokens`, TTL 7 days, single-use atomic rotation. Refresh cookie `ql_rt`: httpOnly, sameSite `lax`, secure only in production, path `/api/v1/auth`, maxAge 7 days.
- Throttler global 60/min per IP (`THROTTLE_LIMIT` override); auth routes: login 10/min, register 5/min, forgot-password 3/15min, verify-reset-code 10/15min, reset-password 10/15min. Each auth limit reads an optional env override (`LOGIN_THROTTLE_LIMIT`, `REGISTER_THROTTLE_LIMIT`, `FORGOT_PASSWORD_THROTTLE_LIMIT`, `VERIFY_RESET_THROTTLE_LIMIT`, `RESET_PASSWORD_THROTTLE_LIMIT`) used only by e2e.
- `Cache-Control: no-store` on every `/api/*` response; CORS origins from `FRONTEND_URL` (comma-separated) with `credentials: true`.
- Spanish LATAM copy everywhere; domain messages are exactly the strings pinned in each task.
- No real secrets, no real credentials and no hex color literals in committed files; `.env.example` holds placeholders only.
- Unit tests: `npx jest <path> -t "<name>"` from `backend/`. E2E tests run against MySQL database `quejas_test` with `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test`, `JWT_SECRET` set and the auth throttle overrides set to `1000`.

## Review Focus

- A missing, expired or garbage Bearer token, or a malformed cookie, reaches a protected route → error envelope with 401 and code `INVALID_CREDENTIALS`, never a 500 or HTML page (tests in Task 4 and Task 9).
- Pagination and filter inputs at their edges (`page=0`, `limit=101`, `from=no-es-fecha`, `isActive=foo`, `status=OTRO`, unknown `sort`) → 400 `VALIDATION_ERROR` with `fields[]`, never 500 (tests in Task 3 and Task 6).
- Free text with `%`, `_`, accents, emoji or 2000 characters is created as a complaint and then searched with `q` → stored verbatim and `q` matches literal occurrences only (test in Task 6).
- Two concurrent `POST /auth/refresh` with the same refresh token → exactly one succeeds, the loser gets 401 `REFRESH_INVALID` (test in Task 4).
- Login with `client: 'admin'` for a `CIUDADANO`, `client: 'app'` for staff, a soft-deleted or inactive account, or after 5 failed attempts → 403/401 with the pinned message and no token; lockout lasts 15 minutes (tests in Task 4).

---

## Task 1: Scaffold de `backend/` y smoke test

**Files:**
- Create: `backend/package.json`, `backend/package-lock.json` (generated by `npm install`), `backend/tsconfig.json`, `backend/tsconfig.build.json`, `backend/nest-cli.json`, `backend/eslint.config.mjs`, `backend/.prettierrc`, `backend/.gitignore`, `backend/.env.example`
- Create: `backend/src/app.module.ts`
- Create: `backend/src/app.module.spec.ts`
- Create: `docker-compose.yml` (repo root)

**Interfaces:**
- Consumes: nothing.
- Produces: npm scripts `build`, `start:dev` (`nest start --watch`), `start:prod` (`node dist/src/main`), `typecheck` (`tsc --noEmit -p tsconfig.json`), `lint` (`eslint "{src,scripts,test}/**/*.ts" --max-warnings=0`), `format`, `test` (`jest`), `test:e2e` (`jest --config ./test/jest-e2e.json`), `prisma:generate`, `prisma:migrate`, `prisma:deploy`, `prisma:seed` (`tsx prisma/seed.ts`), `prisma:studio`, `migrate:mongo` (`tsx scripts/migrate-mongo.ts`); `AppModule` class in `src/app.module.ts`; local services MySQL `127.0.0.1:13308` (db `quejas`, user `root`, password `dev`) and Mailpit SMTP `1025` / UI `8025`.

- [ ] **Step 1: Write the failing smoke test** (`backend/src/app.module.spec.ts`)

```ts
import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';

describe('AppModule', () => {
  it('compila el módulo raíz', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    expect(moduleRef).toBeDefined();
    await moduleRef.close();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/app.module.spec.ts -t "compila el módulo raíz"` (from `backend/`)
Expected: FAIL, cannot resolve `./app.module`.

- [ ] **Step 3: Implement scaffold**

`backend/package.json`: `"name": "backend-quejas-api"`, `"private": true`, scripts above plus `postinstall` `"prisma generate"` and jest block `{ "rootDir": ".", "roots": ["<rootDir>/src", "<rootDir>/scripts"], "testRegex": ".*\\.spec\\.ts$", "testPathIgnorePatterns": ["/node_modules/", "/test/", "/dist/"], "transform": { "^.+\\.(t|j)s$": "ts-jest" }, "testEnvironment": "node" }`.

Dependencies: `@nestjs/common`, `@nestjs/core`, `@nestjs/jwt`, `@nestjs/passport`, `@nestjs/platform-express`, `@nestjs/schedule`, `@nestjs/swagger`, `@nestjs/throttler`, `@prisma/adapter-mariadb`, `@prisma/client`, `bcryptjs`, `class-transformer`, `class-validator`, `compression`, `cookie-parser`, `dotenv`, `helmet`, `mongodb`, `nodemailer`, `passport`, `passport-jwt`, `pino`, `pino-http`, `reflect-metadata`, `rxjs`, `swagger-ui-express`, `uuid` (versions as in Vetia `package.json`). DevDependencies: `@eslint/eslintrc`, `@eslint/js`, `@nestjs/cli`, `@nestjs/schematics`, `@nestjs/testing`, `@types/compression`, `@types/cookie-parser`, `@types/express`, `@types/jest`, `@types/node`, `@types/nodemailer`, `@types/passport-jwt`, `@types/supertest`, `@types/uuid`, `eslint`, `eslint-config-prettier`, `eslint-plugin-prettier`, `globals`, `jest`, `pino-pretty`, `prettier`, `prisma`, `source-map-support`, `supertest`, `ts-jest`, `ts-loader`, `ts-node`, `tsconfig-paths`, `tsx`, `typescript`, `typescript-eslint`. Add `overrides` `{ "mysql2": "^3.27.0" }`.

`tsconfig.json`: copy Vetia's (`module` `commonjs`, `moduleResolution` `node`, `experimentalDecorators`, `emitDecoratorMetadata`, `target` `ES2021`, `strictNullChecks` true, `esModuleInterop` true, `skipLibCheck` true, `outDir` `./dist`). `tsconfig.build.json`: extends `tsconfig.json`, `exclude` `["node_modules", "test", "dist", "**/*spec.ts", "scripts"]`. `nest-cli.json`: copy Vetia's including the `../generated/**/*` asset copy to `./dist/generated`. `eslint.config.mjs` and `.prettierrc` (`{ "singleQuote": true, "trailingComma": "all" }`): copy Vetia's (`eslint`, `typescript-eslint`, prettier plugin, relax unsafe rules for `*.spec.ts`). `backend/.gitignore`: `node_modules`, `dist`, `generated`, `coverage`, `.env`.

`backend/.env.example` keys exactly: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas`, `JWT_SECRET=reemplaza-por-openssl-rand-hex-32-min-32-caracteres`, `PASSWORD_RESET_SECRET=`, `PORT=4000`, `FRONTEND_URL=http://localhost:5173`, `ADMIN_ORIGINS=`, `NODE_ENV=development`, `LOG_LEVEL=info`, `TRUST_PROXY=1`, `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, `SMTP_SECURE=false`, `SMTP_USER=`, `SMTP_PASS=`, `MAIL_FROM=no-reply@quejas.local`, `THROTTLE_LIMIT=60`, `SERVE_ADMIN_STATIC=false`, `ADMIN_DIST=../admin/dist`.

`backend/src/app.module.ts`: `@Module({}) export class AppModule {}` for now (filled in Task 9).

`docker-compose.yml` at repo root: service `db` (`mysql:8.0`, command charset utf8mb4/utf8mb4_unicode_ci, env `MYSQL_ROOT_PASSWORD` default `dev` and `MYSQL_DATABASE` default `quejas`, port `13308:3306`, named volume `mysql_data`, healthcheck `mysqladmin ping` interval 10s retries 10) and service `mailpit` (`axllent/mailpit`, profiles `["mail"]`, ports `1025:1025` and `8025:8025`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm install` then `npx jest src/app.module.spec.ts -t "compila el módulo raíz"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend docker-compose.yml
git commit -m "chore: scaffold nestjs backend workspace and local mysql compose"
```

---

## Task 2: Prisma schema, migración inicial, config y seed

**Files:**
- Create: `backend/prisma/schema.prisma`, `backend/prisma.config.ts`, `backend/prisma/seed.ts`
- Create: `backend/prisma/migrations/<timestamp>_init/migration.sql` (generated by Prisma)
- Create: `backend/src/config/prisma-adapter.ts`, `backend/src/config/prisma.service.ts`, `backend/src/config/prisma.module.ts`
- Create: `backend/src/config/prisma-adapter.spec.ts`

**Interfaces:**
- Consumes: Task 1 scripts and dependencies.
- Produces: Prisma models `User`, `RefreshToken`, `PasswordReset`, `ComplaintType`, `Complaint`, `ComplaintResponse`, `Notification`, `AuditLog` + enums `Role` (`ADMIN`, `SUPPORT`, `SE`, `CIUDADANO`) and `ComplaintStatus` (`PENDIENTE`, `EN_PROCESO`, `REALIZADO`) generated into `backend/generated`; `createPrismaAdapter(databaseUrl?: string): PrismaMariaDb`; `PrismaService` (extends `PrismaClient`, `$connect` on init, `$disconnect` on destroy); `PrismaModule` (`@Global()`, exports `PrismaService`); seed data: 6 complaint types and 4 accounts (below).

- [ ] **Step 1: Write the failing test** (`backend/src/config/prisma-adapter.spec.ts`)

```ts
import { createPrismaAdapter } from './prisma-adapter';

describe('createPrismaAdapter', () => {
  it('crea el adapter con una URL mysql valida', () => {
    expect(() =>
      createPrismaAdapter('mysql://root:dev@127.0.0.1:13308/quejas'),
    ).not.toThrow();
  });

  it('lanza error si no hay DATABASE_URL', () => {
    expect(() => createPrismaAdapter('')).toThrow('DATABASE_URL no está definida');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/config/prisma-adapter.spec.ts -t "lanza error si no hay DATABASE_URL"`
Expected: FAIL, `./prisma-adapter` not found.

- [ ] **Step 3: Implement schema and config**

`prisma/schema.prisma` (verbatim data model; relations, indexes and `@@map` names exactly as below):

```prisma
generator client {
  provider     = "prisma-client"
  output       = "../generated"
  moduleFormat = "cjs"
}

datasource db {
  provider = "mysql"
}

enum Role {
  ADMIN
  SUPPORT
  SE
  CIUDADANO
}

enum ComplaintStatus {
  PENDIENTE
  EN_PROCESO
  REALIZADO
}

model User {
  id                  String              @id @default(uuid())
  name                String
  lastname            String
  ci                  String              @unique
  email               String              @unique
  passwordHash        String
  role                Role                @default(CIUDADANO)
  isActive            Boolean             @default(true)
  failedLoginAttempts Int                 @default(0)
  lockedUntil         DateTime?
  mustChangePassword  Boolean             @default(false)
  deletedAt           DateTime?
  createdAt           DateTime            @default(now())
  updatedAt           DateTime            @updatedAt
  complaintsCreated   Complaint[]         @relation("ComplaintCreatedBy")
  complaintsAssigned  Complaint[]         @relation("ComplaintAssignedTo")
  responses           ComplaintResponse[]
  refreshTokens       RefreshToken[]
  passwordResets      PasswordReset[]
  notifications       Notification[]
  @@map("users")
}

model RefreshToken {
  id        String   @id @default(uuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  tokenHash String   @unique
  expiresAt DateTime
  createdAt DateTime @default(now())
  @@index([userId])
  @@map("refresh_tokens")
}

model PasswordReset {
  id             String    @id @default(uuid())
  userId         String
  user           User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  codeHash       String
  codeExpiresAt  DateTime
  codeAttempts   Int       @default(0)
  tokenHash      String?
  tokenExpiresAt DateTime?
  consumedAt     DateTime?
  requestedIp    String?
  createdAt      DateTime  @default(now())
  @@index([userId])
  @@map("password_resets")
}

model ComplaintType {
  id         String      @id @default(uuid())
  name       String      @unique
  active     Boolean     @default(true)
  createdAt  DateTime    @default(now())
  updatedAt  DateTime    @updatedAt
  complaints Complaint[]
  @@map("complaint_types")
}

model Complaint {
  id           String              @id @default(uuid())
  description  String              @db.Text
  typeId       String
  type         ComplaintType       @relation(fields: [typeId], references: [id])
  status       ComplaintStatus     @default(PENDIENTE)
  createdById  String
  createdBy    User                @relation("ComplaintCreatedBy", fields: [createdById], references: [id])
  assignedToId String?
  assignedTo   User?               @relation("ComplaintAssignedTo", fields: [assignedToId], references: [id])
  locationLat  Float?
  locationLon  Float?
  createdAt    DateTime            @default(now())
  updatedAt    DateTime            @updatedAt
  deletedAt    DateTime?
  responses    ComplaintResponse[]
  notifications Notification[]
  @@index([status])
  @@index([assignedToId])
  @@index([createdById])
  @@index([typeId])
  @@map("complaints")
}

model ComplaintResponse {
  id          String    @id @default(uuid())
  complaintId String
  complaint   Complaint @relation(fields: [complaintId], references: [id])
  response    String    @db.Text
  createdById String
  createdBy   User      @relation(fields: [createdById], references: [id])
  createdAt   DateTime  @default(now())
  @@index([complaintId])
  @@map("complaint_responses")
}

model Notification {
  id          String     @id @default(uuid())
  userId      String
  user        User       @relation(fields: [userId], references: [id])
  complaintId String?
  complaint   Complaint? @relation(fields: [complaintId], references: [id])
  message     String
  read        Boolean    @default(false)
  createdAt   DateTime   @default(now())
  @@index([userId, read])
  @@map("notifications")
}

model AuditLog {
  id         String   @id @default(uuid())
  actorId    String?
  action     String
  entityType String
  entityId   String?
  details    Json?
  createdAt  DateTime @default(now())
  @@index([createdAt])
  @@map("audit_logs")
}
```

`prisma.config.ts`: copy Vetia's (`import 'dotenv/config'`, `defineConfig` with `schema`, `migrations.path = 'prisma/migrations'`, `migrations.seed = 'tsx prisma/seed.ts'`, `datasource.url = process.env.DATABASE_URL`).

`src/config/prisma-adapter.ts`: `export function createPrismaAdapter(databaseUrl?: string): PrismaMariaDb` parsing the URL host, port (default 3306), user, password, database and passing `allowPublicKeyRetrieval: true`; throws `new Error('DATABASE_URL no está definida')` when the resolved URL is empty. `src/config/prisma.service.ts` and `src/config/prisma.module.ts`: copy Vetia's (client imported from `../../generated/client`).

`prisma/seed.ts`: uses `new PrismaClient({ adapter: createPrismaAdapter() })` and `bcrypt.hash(password, 12)`; idempotent with `upsert`:
- Complaint types (`upsert` by `name`, `update: {}`, `active: true`): `Alumbrado`, `Aseo y basura`, `Vías y aceras`, `Agua`, `Ruidos`, `Otros`.
- Accounts (`upsert` by `email`, `update: {}`, all `mustChangePassword: false`):

| email | password | role | name | lastname | ci |
|---|---|---|---|---|---|
| `admin@quejas.local` | `Admin12345!` | `ADMIN` | `Admin` | `Quejas` | `10000001` |
| `soporte@quejas.local` | `Soporte12345!` | `SUPPORT` | `Soporte` | `Quejas` | `10000002` |
| `se@quejas.local` | `Agente12345!` | `SE` | `Agente` | `SE` | `10000003` |
| `ciudadano@quejas.local` | `Ciudadano12345!` | `CIUDADANO` | `Ciudadano` | `Demo` | `12345678` |

- [ ] **Step 4: Generate migration and run test**

Run: `docker compose up -d db`, then `npx prisma generate` and `npx prisma migrate dev --name init` (creates `prisma/migrations/<timestamp>_init/migration.sql`).
Run: `npx jest src/config/prisma-adapter.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/prisma backend/prisma.config.ts backend/src/config
git commit -m "feat(prisma): add complaints schema, initial migration and idempotent seed"
```

---

## Task 3: Infraestructura común (pipe, filtro, interceptor, guards, utils)

**Files:**
- Create: `backend/src/common/exceptions/error-codes.ts`, `app.exception.ts`, `validation.exception.ts`, `index.ts`
- Create: `backend/src/common/decorators/public.decorator.ts`, `roles.decorator.ts`, `current-user.decorator.ts`, `allow-password-change.decorator.ts`
- Create: `backend/src/common/guards/jwt-auth.guard.ts`, `roles.guard.ts`, `password-change.guard.ts`
- Create: `backend/src/common/pipes/validation.pipe.ts`, `backend/src/common/filters/all-exceptions.filter.ts`, `backend/src/common/interceptors/transform.interceptor.ts`
- Create: `backend/src/common/dto/pagination.dto.ts`
- Create: `backend/src/common/security/password-policy.ts`, `rate-limit.ts`
- Create: `backend/src/common/utils/token.util.ts`, `env.util.ts`, `trust-proxy.util.ts`, `sanitize.util.ts`, `like.util.ts`
- Test: `backend/src/common/security/password-policy.spec.ts`, `backend/src/common/utils/sanitize.util.spec.ts`, `backend/src/common/pipes/validation.pipe.spec.ts`, `backend/src/common/filters/all-exceptions.filter.spec.ts`, `backend/src/common/utils/trust-proxy.util.spec.ts`, `backend/src/common/utils/env.util.spec.ts`, `backend/src/common/utils/like.util.spec.ts`, `backend/src/common/dto/pagination.dto.spec.ts`

**Interfaces:**
- Consumes: Task 1 jest/TS toolchain.
- Produces:
  - `ErrorCode` enum, `AppException(message: string, status: HttpStatus, params: { code: ErrorCode; details?: Record<string, unknown> })`, `ValidationException(message: string, fields: FieldError[])`, `FieldError { field: string; message: string; code: string }`.
  - `Role = 'ADMIN' | 'SUPPORT' | 'SE' | 'CIUDADANO'`; `Roles(...roles: Role[])`; `ROLES_KEY`; `Public()`; `IS_PUBLIC_KEY`; `AllowPasswordChange()`; `ALLOW_PASSWORD_CHANGE_KEY`; `AuthenticatedUser { id: string; email: string; name: string; lastname: string; role: Role; mustChangePassword: boolean }`; `AuthenticatedRequest`; `CurrentUser` decorator.
  - `JwtAuthGuard`, `RolesGuard`, `PasswordChangeGuard`; `createValidationPipe(): ValidationPipe`; `AllExceptionsFilter`; `TransformInterceptor`; `sanitizeResponse<T>(value: T): T`; `PaginationDto`; `PaginatedMeta`; `Paginated<T> = { data: T[]; meta: PaginatedMeta }`; `paginatedMeta(page: number, limit: number, total: number): PaginatedMeta`; `hashToken(token: string): string`; `requireJwtSecret(): string`; `parseTrustProxy(raw: string | undefined): number | boolean`; `escapeLike(value: string): string`; `PASSWORD_POLICY`, `PASSWORD_POLICY_MESSAGE`, `isStrongPassword(password: string): boolean`; `IP_RATE_LIMIT_MESSAGE`.

- [ ] **Step 1: Write failing tests**

`password-policy.spec.ts`:
```ts
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from './password-policy';

describe('password-policy', () => {
  it('acepta una contraseña con mayúscula, minúscula, dígito y símbolo de 8+', () => {
    expect(isStrongPassword('Admin12345!')).toBe(true);
  });
  it('rechaza contraseñas sin símbolo, sin mayúscula o cortas', () => {
    expect(isStrongPassword('SinSimbolo12')).toBe(false);
    expect(isStrongPassword('sinmayuscula!1')).toBe(false);
    expect(isStrongPassword('Corta1!')).toBe(false);
  });
  it('expone el mensaje exacto de la política', () => {
    expect(PASSWORD_POLICY_MESSAGE).toBe(
      'La contraseña debe tener al menos 8 caracteres e incluir mayúscula, minúscula, número y símbolo',
    );
  });
});
```

`sanitize.util.spec.ts`: `it('elimina passwordHash, tokens y secretos en objetos anidados y arreglos')` — input `{ id: 'u1', passwordHash: 'x', nested: { refreshToken: 't', tokenHash: 'h', resetToken: 'r', ok: 1 }, list: [{ password: 'p', keep: true }] }` → output `{ id: 'u1', nested: { ok: 1 }, list: [{ keep: true }] }`. `it('conserva fechas y valores primitivos')`.

`validation.pipe.spec.ts`: build `createValidationPipe()`, a DTO with `@IsEmail() email` and `@MinLength(10) description`, transform bad payload, catch `ValidationException` and assert `fields` contains `{ field: 'email', message: 'El formato del email no es válido', code: 'INVALID_FORMAT' }` and `{ field: 'description', message: 'Debe tener al menos 10 caracteres', code: 'MIN_LENGTH' }`.

`all-exceptions.filter.spec.ts`: `it('devuelve envelope con code y details para AppException')`; `it('mapea P2002 a DATABASE_DUPLICATE sin filtrar el mensaje de Prisma')` (status 400, message `Ya existe un registro con esos datos`); `it('mapea 429 del throttler a RATE_LIMITED con mensaje de IP')` (message `IP_RATE_LIMIT_MESSAGE`); `it('oculta el mensaje interno en producción')` (`NODE_ENV=production`, Error `secret SQL` → `Error interno del servidor`, code `INTERNAL_ERROR`).

`pagination.dto.spec.ts`: `it('usa page=1 y limit=20 por defecto')`; `it('rechaza page=0 y limit=101 con errores de validación')` (via `plainToInstance` + `validate`); `it('calcula totalPages redondeando hacia arriba')` (`paginatedMeta(1, 20, 45)` → `{ page: 1, limit: 20, total: 45, totalPages: 3 }`).

`trust-proxy.util.spec.ts`: undefined → 1, `'false'` → false, `'0'` → false, `'true'` → true, `'2'` → 2, `'otro'` → 1.
`env.util.spec.ts`: `it('lanza si JWT_SECRET falta, es corto o es el literal prohibido')`; `it('devuelve el secreto cuando es seguro')`.
`like.util.spec.ts`: `expect(escapeLike('50%_a\\b')).toBe('50\\%\\_a\\\\b')` (backslash, percent and underscore escaped with backslash).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest src/common -t "password-policy"` and `npx jest src/common/filters/all-exceptions.filter.spec.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement common layer**

Copy the Vetia implementations with only the signatures above: `validation.pipe.ts` (Spanish messages + `fields[]` codes same table), `all-exceptions.filter.ts` (PRISMA_ERRORS map, status→code map 400/401/403/404/409/429, never exposes Prisma message), `transform.interceptor.ts` (skips `StreamableFile`, passes objects that already have `success`, otherwise `{ success: true, message: 'Operación realizada correctamente', data?, meta? }` applying `sanitizeResponse`), `sanitize.util.ts` (sensitive keys: `password`, `passwordHash`, `currentPassword`, `newPassword`, `refreshToken`, `refreshTokenHash`, `tokenHash`, `resetToken`), `pagination.dto.ts` (Vetia file plus `export interface Paginated<T>`), `password-policy.ts`, `rate-limit.ts` (`IP_RATE_LIMIT_MESSAGE = 'Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.'`), `token.util.ts`, `env.util.ts`, `trust-proxy.util.ts`.

`like.util.ts`: `export function escapeLike(value: string): string` replaces `\` with `\\`, `%` with `\%` and `_` with `\_`.

Guards:
- `JwtAuthGuard` extends `AuthGuard('jwt')`; returns true when `IS_PUBLIC_KEY` is set; `handleRequest` throws `UnauthorizedException('Token inválido o expirado')`.
- `RolesGuard`: skips public routes, allows when no `@Roles` metadata, throws `ForbiddenException('No tienes permiso para acceder a este recurso')` when role is not in the list.
- `PasswordChangeGuard`: skips public routes and handlers marked `@AllowPasswordChange()`; if `request.user?.mustChangePassword` throws `new AppException('Debes cambiar tu contraseña antes de continuar', HttpStatus.FORBIDDEN, { code: ErrorCode.PASSWORD_CHANGE_REQUIRED })`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest src/common`; `npm run typecheck`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add backend/src/common
git commit -m "feat(common): add validation pipe, error filter, envelope interceptor and guards"
```

---

## Task 4: Módulo Auth completo + Email

**Files:**
- Create: `backend/src/modules/email/email.module.ts`, `email.service.ts`, `email.config.ts`, `email.errors.ts`, `email.template.ts`
- Create: `backend/src/modules/auth/auth.module.ts`, `auth.controller.ts`, `auth.service.ts`, `auth.dto.ts`, `jwt.strategy.ts`, `password-reset.util.ts`, `password-reset-cleanup.service.ts`
- Test: `backend/src/modules/email/email.config.spec.ts`, `email.template.spec.ts`, `backend/src/modules/auth/password-reset.util.spec.ts`, `auth.service.spec.ts`, `password-reset-cleanup.service.spec.ts`, `backend/src/common/guards/guards.spec.ts`
- Create: `backend/test/jest-e2e.json`, `backend/test/test-app.ts`, `backend/test/auth.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 2 `PrismaService`, `Role` enum; Task 3 `createValidationPipe`, `AllExceptionsFilter`, `TransformInterceptor`, guards/decorators, `hashToken`, `requireJwtSecret`, `PASSWORD_POLICY`, `IP_RATE_LIMIT_MESSAGE`, `PaginationDto`, `ErrorCode`, `AppException`.
- Produces:
  - `EmailModule` exporting `EmailService` with `sendPasswordResetCode(to: string, code: string, ttlMinutes?: number): Promise<boolean>`, `isConfigured(): boolean`.
  - `AuthModule` exporting `AuthService` and `JwtModule`; `AuthService` methods: `login(dto: LoginDto): Promise<AuthSession>`, `register(dto: RegisterDto): Promise<PublicUser>`, `refresh(refreshToken: string): Promise<AuthSession>`, `logout(refreshToken: string | undefined): Promise<void>`, `me(userId: string): Promise<PublicUser>`, `updateMe(userId: string, dto: UpdateMeDto): Promise<PublicUser>`, `changePassword(userId: string, dto: ChangePasswordDto): Promise<AuthSession>`, `forgotPassword(email: string, ip: string | undefined): Promise<void>`, `verifyResetCode(email: string, code: string): Promise<{ resetToken: string }>`, `resetPassword(token: string, newPassword: string): Promise<void>`; types `ClientKind = 'admin' | 'app'`, `AuthSession = { accessToken: string; refreshToken: string; user: PublicUser }`, `PublicUser = { id: string; name: string; lastname: string; ci: string; email: string; role: Role; mustChangePassword: boolean }`; `JwtStrategy` returning `AuthenticatedUser`; `PasswordResetCleanupService.cleanup(now?: Date): Promise<number>`; cookie name `REFRESH_COOKIE = 'ql_rt'`.
  - `test/test-app.ts` exports `createTestApp(): Promise<NestApplication>` (creates AppModule, sets `api/v1` prefix, `createValidationPipe()`, `AllExceptionsFilter`, `TransformInterceptor`, `cookieParser()`).

- [ ] **Step 1: Write failing tests**

`email.template.spec.ts`: `it('renderiza el código de 6 dígitos en un bloque de código')` (`renderEmailHtml` output contains `123456` and `Tu código de recuperación`); `it('escapa HTML del asunto y del texto')` (`<script>` becomes `&lt;script&gt;`).
`email.config.spec.ts`: `it('marca configured solo con host, user y pass')`; `it('usa MAIL_FROM o el remitente por defecto no-reply@quejas.local')`.
`password-reset.util.spec.ts`: `it('genera un código de 6 dígitos')` (`/^\d{6}$/`); `it('hashea con HMAC y compara en tiempo constante')`; `it('genera token de 43 caracteres base64url')`; constants `RESET_CODE_TTL_MS = 600000`, `RESET_CODE_MAX_ATTEMPTS = 5`, `RESET_TOKEN_TTL_MS = 900000`; messages `FORGOT_PASSWORD_MESSAGE`, `INVALID_CODE_MESSAGE = 'Código inválido o expirado.'`, `INVALID_TOKEN_MESSAGE = 'Enlace inválido o expirado.'`.

`guards.spec.ts`: `it('JwtAuthGuard deja pasar rutas @Public')`; `it('JwtAuthGuard lanza 401 Token inválido o expirado sin usuario')`; `it('RolesGuard lanza 403 si el rol no está permitido')`; `it('PasswordChangeGuard lanza 403 PASSWORD_CHANGE_REQUIRED con mustChangePassword=true')`; `it('PasswordChangeGuard deja pasar @AllowPasswordChange')`.

`auth.service.spec.ts` (mock `PrismaService`, `JwtService`, `EmailService`; every test name is the contract):
- `it('rechaza soft-deleted o inactivo con 403 ACCOUNT_DISABLED')` → message `Esta cuenta está desactivada; contacta al administrador`.
- `it('bloquea tras 5 intentos fallidos por 15 minutos')` → 5th failure sets `lockedUntil` between now+14m59s and now+15m01s; next login → 403 `ACCOUNT_LOCKED` message `Demasiados intentos fallidos. Intenta de nuevo en 15 minutos`.
- `it('login admin rechaza CIUDADANO con 403 Solo personal autorizado')`.
- `it('login app rechaza ADMIN/SUPPORT/SE con 403 Esta app es solo para ciudadanos')`.
- `it('login de ciudadano con client admin no crea refresh token')` (assert `refreshToken.create` not called).
- `it('login exitoso devuelve accessToken, refreshToken y user sin passwordHash y guarda sha256')` (`tokenHash === hashToken(refreshToken)`).
- `it('refresh rota el token: borra el anterior y crea uno nuevo')`; `it('refresh reutilizado devuelve 401 REFRESH_INVALID')` (delete count 0); `it('refresh concurrente: solo uno gana cuando el delete devuelve count 0')`; `it('refresh expirado devuelve 401 REFRESH_INVALID')`.
- `it('logout borra el refresh token por hash')`.
- `it('changePassword verifica la actual, actualiza hash, limpia mustChangePassword, revoca refresh tokens y devuelve sesión nueva')`; `it('changePassword con contraseña actual incorrecta devuelve 401')`.
- `it('register crea solo CIUDADANO con email en minúsculas y ci normalizada')`; `it('register con email o ci de cuenta soft-deleted responde 409 Esta cuenta está desactivada; contacta al administrador')`; `it('register con email o ci activo responde 409')`.
- `it('updateMe rechaza email duplicado con 409')`.
- `it('forgotPassword siempre resuelve con 200 y guarda hash del código y expiración de 10 minutos')`; `it('forgotPassword de email inexistente no lanza')`; `it('verifyResetCode con código incorrecto incrementa codeAttempts')`; `it('verifyResetCode tras 5 intentos devuelve 400 Código inválido o expirado.')`; `it('verifyResetCode correcto devuelve resetToken y marca consumedAt')`; `it('resetPassword quema el token y actualiza la contraseña')`; `it('resetPassword con token inválido devuelve 400 Enlace inválido o expirado.')`.

`password-reset-cleanup.service.spec.ts`: `it('borra resets no consumidos expirados hace más de 7 días y consumidos hace más de 30 días')`.

`auth.e2e-spec.ts` (against `quejas_test`): `it('POST /api/v1/auth/login ciudadano con client app devuelve 200 y envelope')`, `it('login admin con client admin para ciudadano devuelve 403 "Solo personal autorizado"')`, `it('PATCH /auth/change-password obligatorio: ruta protegida devuelve 403 PASSWORD_CHANGE_REQUIRED y GET /auth/me funciona')`, `it('refresh rota y el token anterior devuelve 401')`, `it('register + login + mi perfil')`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest src/modules/auth -t "bloquea tras 5 intentos"`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement email + auth**

Email module: copy Vetia's `email.config.ts`, `email.errors.ts`, `email.service.ts` and `email.template.ts` adapting branding to `Línea de Quejas` (default from `no-reply@quejas.local`, footer `Línea de Quejas`). `sendPasswordResetCode` body lines: `Hola,` / `Tu código de recuperación es: <code>` / `El código caduca en <ttl> minutos y solo puede usarse una vez.` / `Si no solicitaste restablecer tu contraseña, ignora este mensaje: tu cuenta sigue segura.` / `Línea de Quejas`. Subject `Tu código de recuperación`. Delivery errors are logged, never thrown to the controller.

Auth constants: `ACCESS_TOKEN_TTL = '15m'`, `REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000`, `MAX_FAILED_ATTEMPTS = 5`, `LOCK_MS = 15 * 60 * 1000`, `BCRYPT_ROUNDS = 12`, `DUMMY_PASSWORD_HASH = '$2b$12$1dhYddRSOV5qt8UYRrMIB.u6cyk79gd0hWcZaf0qNQGoeBGVRed3a'`.

`auth.dto.ts`: `LoginDto { identifier: string (@IsString @IsNotEmpty @MaxLength(120)); password: string (@IsString @MinLength(1) @MaxLength(100)); client?: 'admin' | 'app' (@IsOptional @IsIn(['admin','app'])) }`; `RegisterDto { name (@MinLength(2) @MaxLength(60)), lastname (@MinLength(2) @MaxLength(60)), ci (@Matches(/^\d{5,10}$/, { message: 'La cédula debe tener solo dígitos, entre 5 y 10' })), email (@IsEmail), password (@Matches(PASSWORD_POLICY, { message: PASSWORD_POLICY_MESSAGE })) }`; `UpdateMeDto { name?, lastname?, email? }`; `ChangePasswordDto { currentPassword, newPassword (@Matches policy) }`; `RefreshDto { refreshToken?: string }`; `LogoutDto { refreshToken?: string }`; `ForgotPasswordDto { email }`; `VerifyResetCodeDto { email, code (@Matches(/^\d{6}$/, { message: 'El código debe tener 6 dígitos' })) }`; `ResetPasswordDto { token, newPassword (@Matches policy) }`.

Service rules (exact):
- `login`: `client = dto.client ?? 'admin'`. Lookup by `identifier`: contains `@` → `email` lowercased; else digits → `ci`. Reserve attempt under `$transaction` with `SELECT id FROM users WHERE id = ... FOR UPDATE` (Vetia pattern): if `lockedUntil > now` → 403 `ACCOUNT_LOCKED` message `Demasiados intentos fallidos. Intenta de nuevo en 15 minutos`; if `failedLoginAttempts >= 5` set lock and throw same. Missing user → compare against `DUMMY_PASSWORD_HASH` and throw 401 `INVALID_CREDENTIALS` message `Credenciales inválidas`. `deletedAt != null` or `isActive === false` → 403 `ACCOUNT_DISABLED` message `Esta cuenta está desactivada; contacta al administrador`. Wrong password → if attempt reached 5 lock 15 min, throw 401 `Credenciales inválidas`. Client check: `admin` and role `CIUDADANO` → 403 `FORBIDDEN` message `Solo personal autorizado`; `app` and role not `CIUDADANO` → 403 `FORBIDDEN` message `Esta app es solo para ciudadanos`. Success: reset counters, sign access token `{ sub: user.id, role: user.role }`, generate `uuid v4` refresh token, store `{ userId, tokenHash: hashToken(token), expiresAt: now + 7d }`, return `AuthSession`.
- `register`: lowercase email, trim ci, policy password, if any user (including soft-deleted) has that email or ci: soft-deleted → 409 `CONFLICT` message `Esta cuenta está desactivada; contacta al administrador`; active → 409 `CONFLICT` messages `Ya existe un usuario con ese email` / `Ya existe un usuario con esa cédula`. Create role `CIUDADANO`, `mustChangePassword false`.
- `refresh`: inside `$transaction`: find unique by `tokenHash`; missing or `expiresAt <= now` → 401 `REFRESH_INVALID` message `Sesión expirada. Inicia sesión de nuevo`; `deleteMany({ where: { id, expiresAt: { gt: now } } })`; if `count === 0` → 401 `REFRESH_INVALID`; load user, reject missing/deleted/inactive with 401 `REFRESH_INVALID`; create new refresh row; return new session.
- `logout`: if token present, `deleteMany({ where: { tokenHash: hashToken(token) } })`.
- `me`: load user by id; missing/deleted → 404 `NOT_FOUND` message `Usuario no encontrado`; return `PublicUser`.
- `updateMe`: optional fields, email lowercase, uniqueness check (other user) → 409 `Ya existe un usuario con ese email`.
- `changePassword`: load user, compare current → 401 `INVALID_CREDENTIALS` message `La contraseña actual no es correcta`; hash new, set `mustChangePassword: false`, `deleteMany` refresh tokens of user, then issue and return a fresh `AuthSession` (new access token + new refresh token row) for the same user.
- `forgotPassword`: always resolves. Find active non-deleted user by email; if none, return. Mark previous unconsumed rows `consumedAt = now`, create row `{ userId, codeHash: hashResetCode(code), codeExpiresAt: now + 10min, requestedIp }`, call `emailService.sendPasswordResetCode(email, code, 10)` inside try/catch.
- `verifyResetCode`: find latest row of user by email with `consumedAt: null` and `codeExpiresAt > now`; if none or `codeAttempts >= 5` → 400 `INVALID_RESET_CODE` `Código inválido o expirado.`. On mismatch increment `codeAttempts` and throw same. On match set `consumedAt = now`, `codeExpiresAt = new Date(0)`, `tokenHash = hashResetToken(token)`, `tokenExpiresAt = now + 15min`; return `{ resetToken: token }`.
- `resetPassword`: find row with `tokenHash` = `hashResetToken(token)`, `tokenExpiresAt > now`, `consumedAt != null`; else 400 `INVALID_RESET_CODE` `Enlace inválido o expirado.`. Update user passwordHash (bcrypt 12) and `mustChangePassword: false`, set `tokenExpiresAt = new Date(0)`, revoke refresh tokens.

`jwt.strategy.ts`: copy Vetia's simplified (no clinic/permissions): `secretOrKey: requireJwtSecret()`, rejects deleted/inactive with `UnauthorizedException('Token inválido o expirado')`, returns `{ id, email, name, lastname, role, mustChangePassword }`.

`auth.controller.ts` with `@Controller('auth')`, throttles per Global Constraints: `POST register` 201 returns `{ message: 'Cuenta creada correctamente', user }`; `POST login` 200 sets cookie `ql_rt` only when `client !== 'app'` and returns `{ accessToken, refreshToken, user }`; `POST refresh` (@Public) 200 reads `dto.refreshToken ?? req.cookies?.ql_rt`, returns `{ accessToken, refreshToken, user }` and refreshes cookie; `POST logout` 200 clears cookie and returns `{ message: 'Sesión cerrada' }`; `GET me` 200; `PATCH me` 200; `PATCH change-password` 200 returns `{ accessToken, refreshToken, user }` (sets cookie `ql_rt`); `POST forgot-password` 200 `{ message: 'Si el correo está registrado, recibirás un código de recuperación.' }`; `POST verify-reset-code` 200 `{ resetToken }`; `POST reset-password` 200 message `Contraseña actualizada correctamente`. Cookie options: `{ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/v1/auth', maxAge: REFRESH_TTL_MS }`. `@AllowPasswordChange()` only on `GET me`, `PATCH change-password`, `POST logout`.

`auth.module.ts`: `JwtModule.register({ secret: requireJwtSecret(), signOptions: { expiresIn: '15m' } })`, imports `PassportModule` and `EmailModule`, providers `AuthService`, `JwtStrategy`, `PasswordResetCleanupService`, exports `AuthService` + `JwtModule`. Schedule cron `@Cron('20 3 * * *', { timeZone: 'America/Caracas' })` same retention constants as Vetia (7 days unused, 30 days used).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest src/modules/auth src/modules/email src/common/guards`
Expected: PASS.
Run: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test npx prisma migrate deploy` then `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test npx tsx prisma/seed.ts` then `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/auth.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/modules/auth backend/src/modules/email backend/test backend/src/common/guards
git commit -m "feat(auth): add login with client discriminator, refresh rotation, reset by code and email service"
```

---

## Task 5: Módulo Audit + Users

**Files:**
- Create: `backend/src/modules/audit/audit.module.ts`, `audit.service.ts`
- Create: `backend/src/modules/users/users.module.ts`, `users.controller.ts`, `users.service.ts`, `users.dto.ts`, `user.select.ts`
- Test: `backend/src/modules/audit/audit.service.spec.ts`, `backend/src/modules/users/users.service.spec.ts`
- Create: `backend/test/users.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 2 `PrismaService`, `Role`; Task 3 `AppException`, `ErrorCode`, `AuthenticatedUser`, `Roles`, `CurrentUser`, `PaginationDto`, `Paginated`, `paginatedMeta`, `PASSWORD_POLICY`, `hashToken`; Task 4 `AuthService` patterns.
- Produces:
  - `AuditModule` (`@Global()`, exports `AuditService`); `AuditLogParams = { actorId?: string | null; action: string; entityType: string; entityId?: string | null; details?: Record<string, unknown> }`; `AuditService.log(params: AuditLogParams): Promise<void>` (never throws; swallows and logs errors).
  - `UsersService` methods: `findAll(query: ListUsersQueryDto): Promise<Paginated<UserPublic>>`, `findOne(id: string): Promise<UserPublic>`, `create(dto: CreateUserDto, actorId: string): Promise<UserPublic>`, `update(id: string, dto: UpdateUserDto, actorId: string): Promise<UserPublic>`, `remove(id: string, actorId: string): Promise<void>`, `restore(id: string, actorId: string): Promise<UserPublic>`, `getSeWorkload(): Promise<SEWorkloadItem[]>`.
  - `UserPublic = { id: string; name: string; lastname: string; ci: string; email: string; role: Role; isActive: boolean; mustChangePassword: boolean; lockedUntil: Date | null; deletedAt: Date | null; createdAt: Date; updatedAt: Date }`; `USER_PUBLIC_SELECT` const in `user.select.ts`; `SEWorkloadItem = { id: string; name: string; lastname: string; email: string; counts: { PENDIENTE: number; EN_PROCESO: number; REALIZADO: number }; total: number }`.
  - DTOs: `ListUsersQueryDto extends PaginationDto { q?: string; role?: Role; isActive?: boolean (transform 'true'/'false' string); deleted?: boolean (transform 'true'/'false' string) }`, `CreateUserDto { name, lastname, ci (/^\d{5,10}$/), email (@IsEmail), password (@Matches PASSWORD_POLICY), role (@IsIn(['ADMIN','SUPPORT','SE'])) }`, `UpdateUserDto { name?, lastname?, email?, role?: Role, isActive?: boolean }`.

- [ ] **Step 1: Write failing tests**

`audit.service.spec.ts`: `it('crea el registro con actorId, action, entityType, entityId y details')`; `it('no lanza si prisma.auditLog.create falla')`.

`users.service.spec.ts` (mock `PrismaService`, `AuditService`):
- `it('create hashea la contraseña con 12 rondas y fuerza mustChangePassword=true')` (`bcrypt.compare` true and `mustChangePassword: true` in create data).
- `it('create con email o ci de cuenta soft-deleted responde 409 Esta cuenta está desactivada; contacta al administrador')`.
- `it('create con email o ci activo responde 409')`.
- `it('update no permite cambiarse el rol a sí mismo (403 No puedes cambiar tu propio rol)')`.
- `it('update no permite desactivarse a sí mismo (403 No puedes desactivar tu propia cuenta)')`.
- `it('desactivar SE con quejas abiertas responde 409 USER_HAS_OPEN_COMPLAINTS con details.count')` (count of assigned complaints where status not REALIZADO and deletedAt null).
- `it('cambiar rol de SE con quejas abiertas responde 409 USER_HAS_OPEN_COMPLAINTS')`.
- `it('remove de SE con quejas abiertas responde 409 USER_HAS_OPEN_COMPLAINTS')`.
- `it('remove no permite eliminarse a sí mismo (403 No puedes eliminar tu propia cuenta)')`.
- `it('remove hace soft delete, desactiva la cuenta y revoca refresh tokens')` (`deletedAt` non-null, `isActive false`, `refreshToken.deleteMany` called, `audit.log` action `user.delete`).
- `it('restore limpia deletedAt, activa, limpia lockedUntil y failedLoginAttempts')`.
- `it('findAll filtra por q, role e isActive y nunca selecciona passwordHash')` (USER_PUBLIC_SELECT lacks `passwordHash`).
- `it('findAll excluye soft-deleted por defecto y con deleted=true devuelve solo soft-deleted')` (`deletedAt: null` in where when `deleted !== true`; `deletedAt: { not: null }` when `deleted === true`).
- `it('findOne inexistente responde 404 Usuario no encontrado')`.
- `it('getSeWorkload devuelve solo SE activos con counts por estado y total')`.

`users.e2e-spec.ts`: `it('ADMIN lista usuarios paginados sin passwordHash')`, `it('ADMIN crea empleado y el empleado debe cambiar contraseña antes de usar la API (403 PASSWORD_CHANGE_REQUIRED)')`, `it('SUPPORT no puede acceder a /users (403)')`, `it('no permite rol desconocido ni password débil (400 con fields)')`, `it('DELETE /users/:id y POST /users/:id/restore funcionan para ADMIN')`, `it('admin no puede cambiarse el rol a sí mismo (403)')`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest src/modules/users -t "desactivar SE con quejas abiertas"`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement audit + users**

`AuditService.log` writes `auditLog.create({ data: { actorId ?? null, action, entityType, entityId ?? null, details } })` inside try/catch, logging failure with `Logger.error`, never rethrowing.

`UsersController` (`@Controller('users')`, `@UseGuards(JwtAuthGuard, RolesGuard)`):
- `GET /users` `@Roles('ADMIN')` → `findAll(query)`.
- `GET /users/se/workload` `@Roles('SUPPORT','ADMIN')` → `getSeWorkload()`. Declared before `':id'`.
- `GET /users/:id` `@Roles('ADMIN')` → `findOne(id)`.
- `POST /users` `@Roles('ADMIN')` 201 → `create(dto, user.id)`.
- `PATCH /users/:id` `@Roles('ADMIN')` → `update(id, dto, user.id)`.
- `DELETE /users/:id` `@Roles('ADMIN')` → `remove(id, user.id)` (returns `{ message: 'Usuario eliminado correctamente' }`).
- `POST /users/:id/restore` `@Roles('ADMIN')` → `restore(id, user.id)`.

`UsersService` rules:
- `findAll`: where filters `q` on `name/lastname/email/ci` with `escapeLike`, `role`, `isActive`; `deleted === true` → `deletedAt: { not: null }`, otherwise `deletedAt: null` (soft-deleted excluded by default); order `createdAt desc`, `id desc`; `select: USER_PUBLIC_SELECT`.
- `create`: normalize email lowercase, ci trim; look up existing (including deleted) by email or ci: deleted → 409 `CONFLICT` `Esta cuenta está desactivada; contacta al administrador`; active → 409 `CONFLICT` `Ya existe un usuario con ese email` or `Ya existe un usuario con esa cédula`. Hash password bcrypt 12, role from DTO, `mustChangePassword: true`, `isActive: true`.
- `update`: load target (404 `Usuario no encontrado`). If `id === actorId`: `dto.role !== undefined && dto.role !== target.role` → 403 `No puedes cambiar tu propio rol`; `dto.isActive === false` → 403 `No puedes desactivar tu propia cuenta`. If target is `SE` (current role) and (role changes away from `SE` or `isActive === false`): count complaints `{ assignedToId: id, status: { not: 'REALIZADO' }, deletedAt: null }`; if `count > 0` throw `new AppException('Este agente tiene quejas abiertas asignadas. Reasígnalas antes de continuar.', HttpStatus.CONFLICT, { code: ErrorCode.USER_HAS_OPEN_COMPLAINTS, details: { count } })`. Email uniqueness check on change → 409 `Ya existe un usuario con ese email`.
- `remove`: `id === actorId` → 403 `No puedes eliminar tu propia cuenta`. Not found → 404. SE open complaints rule as above. Then `$transaction`: update `{ deletedAt: new Date(), isActive: false }`, `refreshToken.deleteMany({ where: { userId: id } })`; `audit.log({ actorId, action: 'user.delete', entityType: 'User', entityId: id })`.
- `restore`: load including deleted (404 if none); update `{ deletedAt: null, isActive: true, failedLoginAttempts: 0, lockedUntil: null }`; audit `user.restore`.
- `getSeWorkload`: active non-deleted users role `SE`; group complaints by `assignedToId`, status, `deletedAt: null`; return sorted by `name asc`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest src/modules/users src/modules/audit`
Expected: PASS.
Run: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/users.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/modules/users backend/src/modules/audit backend/test/users.e2e-spec.ts
git commit -m "feat(users): add admin user management, restore, SE workload and soft delete with audit"
```

---

## Task 6: Tipos de queja + núcleo de complaints (crear, listar, detalle, stats)

**Files:**
- Create: `backend/src/modules/complaints/complaints.module.ts`, `complaint-types.controller.ts`, `complaint-types.service.ts`, `complaint-types.dto.ts`, `complaints.controller.ts`, `complaints.service.ts`, `complaints.dto.ts`, `complaints.types.ts`
- Test: `backend/src/modules/complaints/complaint-types.service.spec.ts`, `complaints.service.spec.ts`, `complaints.dto.spec.ts`
- Create: `backend/test/complaints.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 2 schema; Task 3 `PaginationDto`, `Paginated`, `paginatedMeta`, `escapeLike`, `AppException`, `ErrorCode`, `AuthenticatedUser`, `Roles`, `CurrentUser`; Task 5 `AuditService` (available for later tasks).
- Produces:
  - `ComplaintTypeItem = { id: string; name: string; active: boolean }`; `ComplaintTypesService`: `list(role: Role, includeInactive: boolean): Promise<ComplaintTypeItem[]>`, `create(dto: CreateComplaintTypeDto): Promise<ComplaintTypeItem>`, `update(id: string, dto: UpdateComplaintTypeDto): Promise<ComplaintTypeItem>`, `remove(id: string): Promise<void>`.
  - Types in `complaints.types.ts`: `ComplaintListItem = { id: string; description: string; status: ComplaintStatus; type: { id: string; name: string }; createdBy: { id: string; name: string; lastname: string }; assignedTo: { id: string; name: string; lastname: string } | null; locationLat: number | null; locationLon: number | null; createdAt: Date; updatedAt: Date; responsesCount?: number }`; `ComplaintResponseItem = { id: string; response: string; createdAt: Date; createdBy: { id: string; name: string; lastname: string } }`; `ComplaintDetail = ComplaintListItem & { responses: ComplaintResponseItem[] }`; `MyResponseItem = { id: string; response: string; createdAt: Date; createdBy: { id: string; name: string; lastname: string }; complaint: { id: string; description: string; status: ComplaintStatus; type: { id: string; name: string } } }`; `ComplaintStats = { total: number; porEstado: Record<ComplaintStatus, number>; sinAsignar: number; ultimas7Dias: number }`.
  - `ComplaintsService` core methods: `create(createdById: string, dto: CreateComplaintDto): Promise<ComplaintListItem>`, `findMine(userId: string, query: PaginationDto): Promise<Paginated<ComplaintListItem>>`, `findMyResponses(userId: string, query: PaginationDto): Promise<Paginated<MyResponseItem>>`, `findAll(query: ListComplaintsQueryDto): Promise<Paginated<ComplaintListItem>>`, `findAssigned(userId: string, query: ListAssignedQueryDto): Promise<Paginated<ComplaintListItem>>`, `getStats(user: AuthenticatedUser): Promise<ComplaintStats>`, `findOne(id: string, user: AuthenticatedUser): Promise<ComplaintDetail>`.
  - DTOs: `CreateComplaintDto { description (@IsString @MinLength(10) @MaxLength(2000)), typeId (@IsUUID), locationLat? (@IsOptional @Type(() => Number) @IsNumber @Min(-90) @Max(90)), locationLon? (@IsOptional @Type(() => Number) @IsNumber @Min(-180) @Max(180)) }`; `ListComplaintsQueryDto extends PaginationDto { status? (@IsOptional @IsEnum(ComplaintStatus)); typeId? (@IsOptional @IsUUID); assignedToId? (@IsOptional @IsUUID); q? (@IsOptional @IsString @MaxLength(200)); from? (@IsOptional @IsISO8601); to? (@IsOptional @IsISO8601); sort? (@IsOptional @IsIn(['createdAt','updatedAt'])) }`; `ListAssignedQueryDto extends PaginationDto { status?; q?; sort? }`; `CreateComplaintTypeDto { name (@IsString @MinLength(2) @MaxLength(60)) }`; `UpdateComplaintTypeDto { name?, active? (@IsBoolean) }`.

- [ ] **Step 1: Write failing tests**

`complaints.dto.spec.ts`:
- `it('CreateComplaintDto rechaza description de 9 caracteres, typeId no UUID y lat fuera de rango')` with `fields` on `description`, `typeId`, `locationLat`.
- `it('CreateComplaintDto acepta description de 2000 caracteres con emoji y acentos')`.
- `it('ListComplaintsQueryDto rechaza page=0, limit=101, from inválido, status desconocido y sort desconocido')` (properties `page`, `limit`, `from`, `status`, `sort`).

`complaint-types.service.spec.ts`:
- `it('list devuelve solo activos para no ADMIN aunque includeInactive sea true')`.
- `it('list para ADMIN con includeInactive=true devuelve también inactivos')`.
- `it('create con nombre duplicado responde 409 Ya existe un tipo de queja con ese nombre')`.
- `it('remove con quejas asociadas responde 409 El tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.')`.
- `it('update y remove inexistente responden 404 Tipo de queja no encontrado')`.

`complaints.service.spec.ts`:
- `it('create valida que el tipo exista y esté activo (400 El tipo de queja no existe o está inactivo)')`.
- `it('create nace PENDIENTE con los campos exactos')` (`status: 'PENDIENTE'`, `deletedAt` not set, `assignedToId` not set).
- `it('findMine filtra createdById, deletedAt null y ordena createdAt desc')`.
- `it('findMyResponses filtra por quejas propias y devuelve complaint.type y createdBy.name')`.
- `it('findAll incluye responsesCount (_count.responses) y filtra status, typeId, assignedToId, q con escapeLike, from y to')`.
- `it('findAll aplica escapeLike a q para que % y _ sean literales')` (assert `contains: escapeLike('50%_a')`).
- `it('findAssigned filtra assignedToId igual al usuario autenticado')`.
- `it('getStats cuenta total, porEstado, sinAsignar y ultimas7Dias')` (últimas 7 días = `createdAt >= now - 7 days`, `deletedAt null`).
- `it('getStats para SE solo cuenta sus quejas asignadas')`.
- `it('findOne ciudadano ajeno responde 404 Queja no encontrada')`.
- `it('findOne SE no asignado responde 404 Queja no encontrada')`.
- `it('findOne ADMIN y SUPPORT ven cualquier queja con detail completo (type, createdBy, assignedTo, responses)')`.
- `it('findOne de queja soft-deleted responde 404')`.
- `it('nunca devuelve passwordHash ni campos planos type_id/typeId en listas')` (mapper picks `type: { id, name }`).

`complaints.e2e-spec.ts`:
- `it('ciudadano crea queja con descripción unicode de 2000 caracteres y la ve en /complaints/mine con type y status')`.
- `it('POST /complaints con typeId inactivo o inexistente devuelve 400 con fields o VALIDATION_ERROR')`.
- `it('GET /complaints con q=% no devuelve quejas que no contienen el carácter literal')` (create one without `%` and one with `%`).
- `it('GET /complaints como CIUDADANO devuelve 403 y GET /complaints/types devuelve solo activos para cualquier rol')`.
- `it('ADMIN crea tipo, lo desactiva, intenta borrarlo con quejas y recibe 409')`.
- `it('GET /complaints/stats como SE solo cuenta sus asignadas')`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest src/modules/complaints -t "ListComplaintsQueryDto rechaza"`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement complaint types + complaints core**

`ComplaintTypesController` (`@Controller('complaints/types')`, registered before `ComplaintsController` in `ComplaintsModule.controllers` so `types` is not captured by `:id`):
- `GET` no `@Roles` (todos los roles autenticados), query `includeInactive?: string`; calls `list(user.role, includeInactive === 'true')`.
- `POST` `@Roles('ADMIN')` 201 `create`.
- `PATCH :id` `@Roles('ADMIN')` `update`.
- `DELETE :id` `@Roles('ADMIN')` `remove` (returns void).

`ComplaintTypesService`: `list` returns `{ id, name, active }` ordered `name asc`; `create` trims name, duplicate check (P2002 also mapped) → 409 `Ya existe un tipo de queja con ese nombre`; `update` 404 `Tipo de queja no encontrado`; `remove` checks `complaint.count({ where: { typeId: id } }) > 0` → 409 `El tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.` (code `CONFLICT`) else delete.

`ComplaintsController` (`@Controller('complaints')`, `@UseGuards(JwtAuthGuard, RolesGuard)`) declaration order matters — static routes before `':id'`:
- `POST` `@Roles('CIUDADANO')` 201 → `create(user.id, dto)`.
- `GET mine` `@Roles('CIUDADANO')` → `findMine(user.id, query: PaginationDto)`.
- `GET mine/responses` `@Roles('CIUDADANO')` → `findMyResponses(user.id, query: PaginationDto)`.
- `GET /complaints` `@Roles('SUPPORT','ADMIN')` → `findAll(query: ListComplaintsQueryDto)`.
- `GET assigned` `@Roles('SE')` → `findAssigned(user.id, query: ListAssignedQueryDto)`.
- `GET stats` `@Roles('SUPPORT','ADMIN','SE')` → `getStats(user)`.
- `GET :id` no `@Roles` (all roles; service scopes) → `findOne(id, user)`.

`ComplaintsService` core:
- Shared `complaintListSelect` with include/select: `type: { select: { id: true, name: true } }`, `createdBy: { select: { id: true, name: true, lastname: true } }`, `assignedTo: { select: { id: true, name: true, lastname: true } }`; `findAll` adds `_count: { select: { responses: true } }` and maps to `responsesCount`; `deletedAt: null` on all queries.
- `create`: `complaintType.findFirst({ where: { id: dto.typeId, active: true } })` else 400 `VALIDATION_ERROR` message `El tipo de queja no existe o está inactivo`; create with `status: PENDIENTE`; returns mapped item.
- `findMine`: where `{ createdById: userId, deletedAt: null }`, order `createdAt desc`, paginated.
- `findMyResponses`: `complaintResponse.findMany({ where: { complaint: { createdById: userId, deletedAt: null } } })` include `createdBy` and `complaint { include: { type } }`; map to `MyResponseItem`; order `createdAt desc`, paginated.
- `findAll`: filters `status`, `typeId`, `assignedToId`, `q` → `description: { contains: escapeLike(q) }`, `from` → `createdAt: { gte: new Date(from) }`, `to` → `createdAt: { lte: new Date(to) }` (if both provided and `from > to` → 400 `VALIDATION_ERROR` message `El rango de fechas no es válido`); order from `sort` whitelist default `createdAt desc`.
- `findAssigned`: where `{ assignedToId: userId, deletedAt: null, status?, description contains escapeLike(q)? }`.
- `getStats`: base where `{ deletedAt: null, ...(user.role === 'SE' ? { assignedToId: user.id } : {}) }`; counts by `status`, `sinAsignar = count({ ...base, assignedToId: null })`, `ultimas7Dias = count({ ...base, createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } })`.
- `findOne`: where `{ id, deletedAt: null }`; if none → 404 `Queja no encontrada`. Role scoping: `CIUDADANO` requires `createdById === user.id` else 404; `SE` requires `assignedToId === user.id` else 404; `ADMIN`/`SUPPORT` unrestricted. Include responses ordered `createdAt asc` with `createdBy`. Return `ComplaintDetail`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest src/modules/complaints`
Expected: PASS.
Run: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/complaints.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/modules/complaints backend/test/complaints.e2e-spec.ts
git commit -m "feat(complaints): add complaint types, citizen complaint creation, scoped lists, stats and detail"
```

---

## Task 7: Módulo Notifications

**Files:**
- Create: `backend/src/modules/notifications/notifications.module.ts`, `notifications.controller.ts`, `notifications.service.ts`
- Test: `backend/src/modules/notifications/notifications.service.spec.ts`
- Create: `backend/test/notifications.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 2 `PrismaService`; Task 3 `PaginationDto`, `Paginated`, `paginatedMeta`.
- Produces:
  - `NotificationItem = { id: string; message: string; read: boolean; complaintId: string | null; createdAt: Date }`; `CreateNotificationInput = { userId: string; complaintId?: string | null; message: string }`.
  - `NotificationsService`: `create(input: CreateNotificationInput): Promise<void>`, `listMine(userId: string, query: PaginationDto): Promise<Paginated<NotificationItem>>`, `markRead(userId: string, id: string): Promise<NotificationItem>`, `markAllRead(userId: string): Promise<{ updated: number }>`. Module exports `NotificationsService`.

- [ ] **Step 1: Write failing tests**

`notifications.service.spec.ts`:
- `it('create guarda message, userId y complaintId')`.
- `it('listMine filtra por userId y ordena createdAt desc paginado')`.
- `it('markRead de notificación ajena o inexistente responde 404 Notificación no encontrada')`.
- `it('markRead marca read=true y devuelve solo id, message, read, complaintId, createdAt')`.
- `it('markAllRead actualiza solo las no leídas del usuario')` (where `{ userId, read: false }`, returns `{ updated: count }`).

`notifications.e2e-spec.ts`: `it('GET /notifications devuelve solo las mías con meta')`, `it('PATCH /notifications/:id/read de otro usuario devuelve 404')`, `it('PATCH /notifications/read-all devuelve updated')`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest src/modules/notifications -t "create guarda message"`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement notifications module**

`NotificationsController` (`@Controller('notifications')`): `GET` → `listMine(user.id, query: PaginationDto)`; `PATCH read-all` declared before `PATCH :id/read` → `markAllRead(user.id)`; `PATCH :id/read` → `markRead(user.id, id)`.
`NotificationsService`: `create` inserts row (no audit); `markRead` loads by `{ id, userId }` else 404 `Notificación no encontrada`, updates `read: true`, maps to `NotificationItem`; `listMine` selects only `NotificationItem` fields.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest src/modules/notifications`
Expected: PASS.
Run: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/notifications.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/modules/notifications backend/test/notifications.e2e-spec.ts
git commit -m "feat(notifications): add notification creation, own list and read endpoints"
```

---

## Task 8: Flujo de complaints (asignar, desasignar, estado, respuestas, notificaciones, auditoría, borrado)

**Files:**
- Modify: `backend/src/modules/complaints/complaints.controller.ts`, `complaints.service.ts`, `complaints.module.ts`
- Create: `backend/src/modules/complaints/complaints-responses.service.ts`, `notification-messages.ts`
- Modify: `backend/src/modules/complaints/complaints.dto.ts` (add `AssignComplaintDto`, `UpdateComplaintStatusDto`, `CreateResponseDto`)
- Test: `backend/src/modules/complaints/complaints.service.workflow.spec.ts`
- Create: `backend/test/complaints-workflow.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 6 `ComplaintsService` core, types, DTOs; Task 5 `AuditService`; Task 7 `NotificationsService`.
- Produces:
  - DTOs: `AssignComplaintDto { assignedToId: string (@IsUUID) }`; `UpdateComplaintStatusDto { status: ComplaintStatus (@IsEnum(ComplaintStatus)) }`; `CreateResponseDto { response: string (@IsString @MinLength(1) @MaxLength(2000)) }`.
  - `ALLOWED_SE_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = { PENDIENTE: ['EN_PROCESO'], EN_PROCESO: ['REALIZADO'], REALIZADO: [] }` in `complaints.types.ts`.
  - `NOTIFICATION_MESSAGES` in `notification-messages.ts`: `assignedToSe = 'Se te asignó una nueva queja.'`, `unassignedFromSe = 'Se te desasignó una queja.'`, `responseAdded = 'Se agregó una respuesta a tu queja.'`, `statusChanged(status: ComplaintStatus): string` returning `'Tu queja cambió a estado ' + STATUS_LABELS[status] + '.'` with `STATUS_LABELS = { PENDIENTE: 'Pendiente', EN_PROCESO: 'En proceso', REALIZADO: 'Realizado' }`.
  - `ComplaintsService` workflow methods: `assign(id: string, dto: AssignComplaintDto, actor: AuthenticatedUser): Promise<ComplaintDetail>`, `unassign(id: string, actor: AuthenticatedUser): Promise<ComplaintDetail>`, `changeStatus(id: string, dto: UpdateComplaintStatusDto, actor: AuthenticatedUser): Promise<ComplaintDetail>`, `addResponse(id: string, dto: CreateResponseDto, actor: AuthenticatedUser): Promise<ComplaintDetail>`, `remove(id: string, actor: AuthenticatedUser): Promise<void>`.
  - `ComplaintsResponsesService.create(complaintId: string, dto: CreateResponseDto, actor: AuthenticatedUser): Promise<ComplaintResponseItem>` (inserts row; called inside `addResponse`); exported from `ComplaintsModule`? Only used inside module.

- [ ] **Step 1: Write failing tests** (`complaints.service.workflow.spec.ts`, mock `PrismaService`, `NotificationsService`, `AuditService`)

Transition rules:
- `it('SE asignado puede PENDIENTE -> EN_PROCESO')`.
- `it('SE asignado puede EN_PROCESO -> REALIZADO')`.
- `it('SE no puede PENDIENTE -> REALIZADO ni EN_PROCESO -> PENDIENTE (403 No puedes realizar esa transición de estado)')`.
- `it('SE no asignado a la queja recibe 404')`.
- `it('ADMIN puede cualquier transición entre estados distintos')` (PENDIENTE → REALIZADO allowed).
- `it('cambiar al mismo estado responde 409 La queja ya se encuentra en ese estado')`.
- `it('cambio de estado notifica al ciudadano con el mensaje de estado y registra audit complaint.status')`.

Assignment:
- `it('assign valida que el destino sea usuario SE activo y no eliminado (400 El usuario asignado debe ser un agente SE activo)')`.
- `it('assign de queja inexistente o eliminada responde 404 Queja no encontrada')`.
- `it('assign a la misma persona ya asignada responde 409')`; `it('assign de queja REALIZADO responde 409 No se puede reasignar una queja finalizada')`.
- `it('assign notifica al SE (assignedToSe) y audita complaint.assign con assignedToId en details')`.
- `it('unassign solo permite PENDIENTE o EN_PROCESO (409 Solo se puede desasignar una queja pendiente o en proceso)')`.
- `it('unassign sin asignado responde 409 La queja no está asignada')`.
- `it('unassign notifica al SE previo (unassignedFromSe) y audita complaint.unassign')`.

Responses:
- `it('SE asignado agrega respuesta y la queja PENDIENTE pasa a EN_PROCESO')`.
- `it('ADMIN agrega respuesta en cualquier estado')`.
- `it('respuesta a queja no asignada por SE responde 404')`.
- `it('respuesta notifica al ciudadano (responseAdded) y audita complaint.response')`.
- `it('addResponse devuelve el detalle con la nueva respuesta y createdBy')`.

Delete:
- `it('remove hace soft delete (deletedAt) y audita complaint.delete')`.

`complaints-workflow.e2e-spec.ts` (one sequential flow): `it('flujo completo: ciudadano crea, soporte asigna, SE responde, SE cambia a REALIZADO, ciudadano ve respuesta y notificación')`, `it('SE no puede asignar ni cambiar estado de queja ajena (403/404)')`, `it('SUPPORT puede asignar y desasignar; ADMIN puede eliminar la queja (soft)')`, `it('ADMIN no puede asignar a un CIUDADANO (400)')`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest src/modules/complaints -t "SE asignado puede PENDIENTE"`
Expected: FAIL, `assign`/`changeStatus` do not exist.

- [ ] **Step 3: Implement workflow**

Controller routes added (still under `/complaints`, all with guard + `@Roles`):
- `PATCH :id/assign` `@Roles('SUPPORT','ADMIN')` → `assign(id, dto, user)`.
- `PATCH :id/unassign` `@Roles('SUPPORT','ADMIN')` → `unassign(id, user)`.
- `PATCH :id/status` `@Roles('SE','ADMIN')` → `changeStatus(id, dto, user)`.
- `POST :id/responses` `@Roles('SE','ADMIN')` 201 → `addResponse(id, dto, user)`.
- `DELETE :id` `@Roles('ADMIN')` → `remove(id, user)`.

Service rules (exact):
- Private `loadComplaintForActor(id, actor)`: load `{ id, status, assignedToId, createdById, deletedAt }`; deleted or missing → 404 `Queja no encontrada`; if actor is `SE` and `assignedToId !== actor.id` → 404.
- `assign`: load non-deleted complaint (else 404). Target `user.findUnique({ where: { id: dto.assignedToId } })` must exist, `role === 'SE'`, `isActive`, `deletedAt === null` else 400 `VALIDATION_ERROR` `El usuario asignado debe ser un agente SE activo`. If `complaint.status === 'REALIZADO'` → 409 `No se puede reasignar una queja finalizada`. If `complaint.assignedToId === dto.assignedToId` → 409 `La queja ya está asignada a ese agente`. Update `assignedToId`; notify `notifications.create({ userId: dto.assignedToId, complaintId: id, message: NOTIFICATION_MESSAGES.assignedToSe })`; `audit.log({ actorId: actor.id, action: 'complaint.assign', entityType: 'Complaint', entityId: id, details: { assignedToId: dto.assignedToId } })`; return `findOne(id, actor)`.
- `unassign`: load non-deleted; if no `assignedToId` → 409 `La queja no está asignada`; if status `REALIZADO` → 409 `Solo se puede desasignar una queja pendiente o en proceso`; save previous assignee; update `assignedToId: null`; notify previous SE `unassignedFromSe`; audit `complaint.unassign`; return detail.
- `changeStatus`: load for actor (SE scoping); if `dto.status === complaint.status` → 409 `La queja ya se encuentra en ese estado`. If actor role `SE` and `!ALLOWED_SE_TRANSITIONS[complaint.status].includes(dto.status)` → 403 `FORBIDDEN` `No puedes realizar esa transición de estado`. ADMIN skips transition table. Update status; notify `createdById` with `NOTIFICATION_MESSAGES.statusChanged(dto.status)`; audit `complaint.status` details `{ from, to }`; return detail.
- `addResponse`: load for actor; call `responsesService.create(id, dto, actor)`; if complaint was `PENDIENTE` update status `EN_PROCESO`; notify `createdById` `responseAdded`; audit `complaint.response` details `{ responseId }`; return detail.
- `remove`: load non-deleted (else 404); update `{ deletedAt: new Date() }`; audit `complaint.delete`.
- `ComplaintsModule` imports `NotificationsModule`; providers add `ComplaintsResponsesService`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest src/modules/complaints`
Expected: PASS.
Run: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/complaints-workflow.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/modules/complaints backend/test/complaints-workflow.e2e-spec.ts
git commit -m "feat(complaints): add assignment, status transitions, responses, notifications and audit trail"
```

---

## Task 9: Health, AppModule, bootstrap (main.ts), Swagger, estático admin y e2e smoke

**Files:**
- Create: `backend/src/modules/health/health.controller.ts`, `health.module.ts`
- Create: `backend/src/common/security/csp.ts`
- Create: `backend/src/main.ts`, `backend/src/app.setup.ts`
- Modify: `backend/src/app.module.ts`, `backend/test/test-app.ts` (delegate global setup to `configureApp`)
- Test: `backend/src/modules/health/health.controller.spec.ts`
- Create: `backend/test/app.e2e-spec.ts`, `backend/test/seed.e2e-spec.ts`

**Interfaces:**
- Consumes: every module prior (Auth, Users, Complaints, Notifications, Audit, Email, Prisma).
- Produces: `configureApp(app: INestApplication, env?: NodeJS.ProcessEnv): void` in `src/app.setup.ts` (prefix `api/v1`, trust proxy, cookieParser, compression, no-store middleware for `/api/*`, ValidationPipe, AllExceptionsFilter, TransformInterceptor); `HealthController` with `GET /api/v1/health` (`@Public()`) returning `{ status: 'ok' | 'error', database: 'connected' | 'disconnected', timestamp: string }`; `buildCspDirectives(env?): CspDirectives`; `bootstrap(): Promise<void>` in `main.ts`; full `AppModule` with `ScheduleModule.forRoot()`, `ThrottlerModule.forRoot([{ ttl: 60000, limit: Number(env.THROTTLE_LIMIT || 60) }], errorMessage: IP_RATE_LIMIT_MESSAGE)`, `PrismaModule`, `AuditModule`, `EmailModule`, `AuthModule`, `UsersModule`, `NotificationsModule`, `ComplaintsModule`, `HealthModule`, `APP_GUARD` providers in order `ThrottlerGuard`, `JwtAuthGuard`, `RolesGuard`, `PasswordChangeGuard`.

- [ ] **Step 1: Write failing tests**

`health.controller.spec.ts`: `it('devuelve status ok y database connected cuando SELECT 1 funciona')`; `it('devuelve status error y database disconnected cuando la consulta falla')`.

`seed.e2e-spec.ts`: `it('el seed es idempotente: 6 tipos y 4 cuentas demo con los datos exactos')` (counts and emails); `it('login de las 4 cuentas demo funciona con su client correcto')`.

`app.e2e-spec.ts` (uses `createTestApp()`):
- `it('GET /api/v1/health responde 200 con status, database y timestamp')`.
- `it('respuesta exitosa lleva envelope success, message y data')`.
- `it('ruta inexistente responde 404 con envelope y code NOT_FOUND')`.
- `it('ruta protegida sin token responde 401 con code INVALID_CREDENTIALS')`.
- `it('ruta protegida con Bearer basura responde 401 con envelope')`.
- `it('cookie malformada no rompe la petición (401 o 403 con envelope JSON)')`.
- `it('respuesta /api/* lleva Cache-Control: no-store')` (assert header in `createTestApp` since middleware lives in `configureApp`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest src/modules/health`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement health + bootstrap + module wiring**

`HealthController`: `@Public()`, `@Controller('health')`, `check()` calls `$queryRaw` with SELECT 1 and returns the exact object above; catch returns `status: 'error'`, `database: 'disconnected'`.

`csp.ts`: copy Vetia's `servesHttps` + `buildCspDirectives` (scriptSrc self, imgSrc self/data/blob, frameAncestors none, `upgradeInsecureRequests: servesHttps(env) ? [] : null`).

`app.setup.ts` `configureApp`: `app.setGlobalPrefix('api/v1')`; `app.set('trust proxy', parseTrustProxy(env.TRUST_PROXY))`; `app.use(cookieParser())`; `app.use(compression())`; middleware setting `Cache-Control: no-store` when `req.path.startsWith('/api/')`; `app.useGlobalPipes(createValidationPipe())`; `app.useGlobalFilters(new AllExceptionsFilter())`; `app.useGlobalInterceptors(new TransformInterceptor())`.

`main.ts`: `process.env.TZ = process.env.TZ || 'America/Caracas'`; `import 'dotenv/config'`; create `NestExpressApplication`; `configureApp(app)`; helmet with `contentSecurityPolicy: { directives: buildCspDirectives(process.env) }`; `pinoHttp` with level `LOG_LEVEL || 'info'`, redact paths `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `req.body.password`, `req.body.currentPassword`, `req.body.newPassword`, `req.body.refreshToken`, censor `[REDACTED]`, `genReqId` uuid stored on `req.requestId`, `autoLogging.ignore` for `/api/v1/health`, `customProps` returning `{ userId: req.user?.id }`, `pino-pretty` transport only when `NODE_ENV !== 'production'`; CORS origins from `FRONTEND_URL` split by comma plus optional `ADMIN_ORIGINS` (same split), trimmed and filtered, `credentials: true`; static admin: enabled when `env.SERVE_ADMIN_STATIC === 'true'` or (undefined and `NODE_ENV === 'production'`), dir `env.ADMIN_DIST || path.join(process.cwd(), '..', 'admin', 'dist')`, serve with `setHeaders` (assets under `/assets/` immutable 1 year, `index.html` `no-cache, must-revalidate`) and SPA fallback to `index.html` for non-`/api` paths that accept HTML without a file extension; Swagger at `api/docs` only when `NODE_ENV !== 'production'` (`setTitle('Línea de Quejas API')`, `setVersion('1.0')`, `addBearerAuth()`); `await app.listen(process.env.PORT || 4000)`.

`app.module.ts`: full wiring as in Interfaces; `test/test-app.ts` `createTestApp()` calls `configureApp(app)` after creating the Nest app with `AppModule`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest src/modules/health`; `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test npx tsx prisma/seed.ts` twice; `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json test/app.e2e-spec.ts test/seed.e2e-spec.ts`
Expected: PASS.
Run: `docker compose up -d db`, `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas JWT_SECRET=0123456789abcdef0123456789abcdef npm run start:dev`, then `curl -s http://localhost:4000/api/v1/health` → 200 body with `success`; `curl -sI http://localhost:4000/api/docs` → 200 in dev (manual check; Swagger setup lives in `main.ts`).

- [ ] **Step 5: Commit**

```bash
git add backend/src/main.ts backend/src/app.setup.ts backend/src/app.module.ts backend/src/common/security/csp.ts backend/src/modules/health backend/test
git commit -m "feat(api): wire app module, bootstrap hardening, swagger, static admin serving and smoke e2e"
```

---

## Task 10: Script de migración Mongo → MySQL

**Files:**
- Create: `backend/scripts/migrate-mongo.mappers.ts`, `backend/scripts/migrate-mongo.ts`
- Test: `backend/scripts/migrate-mongo.mappers.spec.ts`

**Interfaces:**
- Consumes: `backend/generated/client` (`PrismaClient`), `createPrismaAdapter` (Task 2), `mongodb` dependency (Task 1).
- Produces:
  - Mappers in `migrate-mongo.mappers.ts`: `pickRole(roleNames: string[]): Role` (priority `admin` > `support` > `se` > `ciudadano`; empty → `CIUDADANO`); `mapStatusName(name: string | undefined): ComplaintStatus` (`pendiente` → `PENDIENTE`, `en proceso` → `EN_PROCESO`, `realizado` → `REALIZADO`, trimmed/lowercased, unknown → `PENDIENTE`); `normalizeCi(value: unknown): string` (`String(value).trim().replace(/\./g, '')`); `normalizeEmail(value: unknown): string` (trim + lowercase); `mapCoordinates(input?: { lat?: unknown; lon?: unknown }): { locationLat: number | null; locationLon: number | null }`; `mapComplaintCreateInput(doc: OldComplaintDoc, refs: { userIdByOldId: Map<string, string>; typeIdByOldId: Map<string, string>; statusNameByOldId: Map<string, string> }): { description: string; typeId: string; status: ComplaintStatus; createdById: string; assignedToId: string | null; locationLat: number | null; locationLon: number | null; createdAt: Date; updatedAt: Date } | null`; `MigrationReport = { dryRun: boolean; users: Counter; complaintTypes: Counter; complaints: Counter; responses: Counter; notifications: Counter }` with `Counter = { created: number; skipped: number }`.
  - CLI `scripts/migrate-mongo.ts`: reads `MONGO_URI` and `DATABASE_URL` (throws clear message if missing), accepts `--dry-run`, never writes or deletes in Mongo, prints the final `MigrationReport` as JSON.

- [ ] **Step 1: Write failing tests** (`scripts/migrate-mongo.mappers.spec.ts`)

- `it('pickRole prioriza admin > support > se > ciudadano y cae a CIUDADANO sin roles')`.
- `it('mapStatusName mapea pendiente, en proceso y realizado ignorando mayúsculas y espacios')`; `it('mapStatusName desconocido cae a PENDIENTE')`.
- `it('normalizeCi convierte número a string sin puntos y recorta espacios')` (`12345678` → `'12345678'`; `'12.345.678 '` → `'12345678'`).
- `it('normalizeEmail recorta y pasa a minúsculas')`.
- `it('mapCoordinates tolera documento sin coordenadas y valores nulos')` (`null` lat/lon).
- `it('mapComplaintCreateInput conserva createdAt, mapea status y tipo y devuelve null si falta el creador o el tipo')`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest scripts/migrate-mongo.mappers.spec.ts -t "pickRole"`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement mappers and script**

Mapping from old collections (read-only in Mongo): `users` (`_id`, `name`, `lastname`, `ci` number, `email`, `password` bcrypt hash, optional `createdAt`), `user_roles` (`user_id`, `role_id`), `roles` (`_id`, `name`), `complaint_types` (`_id`, `name`), `statuses` (`_id`, `name`), `complaints` (`description`, `type_id`, `status_id`, `assignedTo`, `createdBy`, `location_coordinates.lat/lon`, `createdAt`, `updatedAt`), `responses` (`complaint_id`, `response`, `createdBy`, `createdAt`), `notifications` (`user_id`, `complaint_id`, `message`, `read`, `createdAt`).

Idempotent upsert plan (natural keys, never delete Mongo; existing rows skip and add their new id to the old→new map):
- Users: find existing by `email` or `ci` (normalized); skip if found, else `user.create` with `passwordHash: doc.password`, `role: pickRole`, `mustChangePassword: false`, `isActive: true`, `createdAt` from doc when present.
- Complaint types: find by `name`; create with `active: true` if missing.
- Complaints: build with `mapComplaintCreateInput`; skip (`skipped++`) when mapper returns `null`; skip when existing complaint with same `createdById + description + createdAt`; keep `createdAt` and `updatedAt`.
- Responses: skip when the complaint or creator is unmapped; skip when existing response with same `complaintId + createdAt` exists; create with `createdById` from mapped user.
- Notifications: skip when target user or complaint unmapped; skip when existing with same `userId + createdAt + message`; create with `read`.
- `--dry-run` reads and maps but performs no Prisma writes; counters still reflect planned created/skipped (report has `dryRun: true`).
- Log report JSON and exit 0; on error print message and exit 1; always close Mongo client and Prisma.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest scripts/migrate-mongo.mappers.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/scripts
git commit -m "feat(migration): add idempotent mongo to mysql migration script with pure mappers and dry-run"
```

---

## Task 11: Docker, README, .env.example raíz y eliminación del legacy Express

**Files:**
- Create: `backend/Dockerfile`, `backend/docker-entrypoint.sh`, `backend/.dockerignore`
- Create: `README.md` (repo root), `.env.example` (repo root)
- Modify: `.gitignore` (repo root)
- Delete (repo root legacy): `server.js`, `socket.js`, `App.jsx`, `main.jsx`, `index.html`, `package.json`, `package-lock.json`, `components/`, `Controller/`, `Database/`, `Pages/`, `routes/`, `services/`

**Interfaces:**
- Consumes: completed backend tasks; legacy file list verified with `ls` before removal.
- Produces: container image from `backend/` that runs `prisma migrate deploy` only when `RUN_MIGRATIONS=true`, README with local start, seed credentials, verification commands and folder architecture; root `.env.example` documenting compose and API variables; clean repo root containing only `backend/`, `admin/` (other plan), `docs/`, `docker-compose.yml`, `.gitignore`, `.env.example`, `README.md`.

- [ ] **Step 1: Verify legacy list before deleting**

Run: `git ls-files server.js socket.js App.jsx main.jsx index.html package.json package-lock.json components Controller Database Pages routes services`
Expected: the exact files listed in Files; note anything extra and add it to the deletion.

- [ ] **Step 2: Write Dockerfile and entrypoint**

`backend/Dockerfile` (based on Vetia's, without whisper): stages `base` (`node:22-alpine`, `apk add --no-cache openssl`), `deps` (`npm ci` with `prisma` folder + `prisma.config.ts`), `builder` (`npx prisma generate`, `npm run build`, assert `dist/generated/client.js` and `dist/src/main.js`), `runner` (`ENV NODE_ENV=production PORT=4000`, install prod deps with `npm ci --omit=dev --ignore-scripts`, install `prisma@7.10.1` as runtime CLI, `npm rebuild @prisma/engines`, copy `dist`, `docker-entrypoint.sh`, `USER node`, `EXPOSE 4000`, `HEALTHCHECK` using `fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/v1/health')`, `ENTRYPOINT ["docker-entrypoint.sh"]`, `CMD ["node", "dist/src/main"]`).

`backend/docker-entrypoint.sh`: copy Vetia's (`set -e`; if `RUN_MIGRATIONS=true` run `./node_modules/.bin/prisma migrate deploy --schema=./prisma/schema.prisma`; `exec "$@"`), executable bit set. `backend/.dockerignore`: `node_modules`, `dist`, `generated`, `coverage`, `.env`.

- [ ] **Step 3: Write root README, root .env.example and .gitignore; remove legacy**

`README.md` sections: descripción, arquitectura de carpetas (`backend/src/modules/*`, `backend/prisma`, `backend/scripts`, `admin`), requisitos (Node 22, Docker), arranque local (`docker compose up -d db`, `cp backend/.env.example backend/.env`, `cd backend && npm install`, `npx prisma migrate deploy`, `npm run prisma:seed`, `npm run start:dev`), credenciales semilla table (same 4 accounts and types as Task 2), comandos de verificación (`npm run typecheck`, `npm run lint`, `npx jest --silent`, `test:e2e` against `quejas_test`, `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code`), migración Mongo (`npx tsx scripts/migrate-mongo.ts --dry-run` then without flag, env `MONGO_URI`/`DATABASE_URL`), despliegue Railway (`backend` service, `SERVE_ADMIN_STATIC=true`, `DATABASE_URL`), mailpit (`docker compose --profile mail up -d`, UI `8025`).

`.env.example` root: `MYSQL_ROOT_PASSWORD=dev`, `MYSQL_DATABASE=quejas`, `DB_PORT=13308`, `API_PORT=4000`, `JWT_SECRET=reemplaza-por-openssl-rand-hex-32-min-32-caracteres`, `FRONTEND_URL=http://localhost:5173`, `RUN_MIGRATIONS=true`, `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, `SMTP_SECURE=false`, `SMTP_USER=`, `SMTP_PASS=`, `MAIL_FROM=no-reply@quejas.local`. No real secrets.

`.gitignore` root: add `node_modules/`, `dist/`, `generated/`, `coverage/`, `.env`, `backend/.env`, `backend/node_modules/`, `admin/node_modules/`, keep `/.env`.

Delete legacy with `git rm -r server.js socket.js App.jsx main.jsx index.html package.json package-lock.json components Controller Database Pages routes services`. Do not delete `docs/`, `docker-compose.yml`, `.gitignore`. Verify `ls -a` shows no orphan legacy files.

- [ ] **Step 4: Verify Docker build and repo state**

Run: `docker build -t backend-quejas-api ./backend`
Expected: build succeeds; `docker compose up -d db` still healthy; `git status --short` shows only planned deletions and additions.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: add docker runtime, README, root env example and remove legacy express frontend"
```

---

## Task 12: Verificación final del backend

**Files:**
- Modify: only files needed to fix failures found by the checks below.
- Test: existing unit and e2e suites.

**Interfaces:**
- Consumes: every prior task.
- Produces: green `typecheck`, `lint`, unit tests, e2e suite on `quejas_test`, and an empty `prisma migrate diff`; manual curl evidence documented in the commit message body.

- [ ] **Step 1: Typecheck and lint**

Run (in `backend/`): `npm run typecheck && npm run lint`
Expected: exit 0, no errors, no warnings. Fix any error in the owning module before continuing.

- [ ] **Step 2: Unit tests**

Run: `npx jest --silent`
Expected: all suites PASS (common, auth, email, users, audit, complaint-types, complaints, notifications, migration mappers). Fix failures in place.

- [ ] **Step 3: E2E suite and migration diff**

Run (in `backend/`):
`docker compose up -d db`
`DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test npx prisma migrate deploy`
`DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef LOGIN_THROTTLE_LIMIT=1000 REGISTER_THROTTLE_LIMIT=1000 FORGOT_PASSWORD_THROTTLE_LIMIT=1000 VERIFY_RESET_THROTTLE_LIMIT=1000 RESET_PASSWORD_THROTTLE_LIMIT=1000 npx jest --config ./test/jest-e2e.json --runInBand`
Expected: all e2e suites PASS.
Run: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code`
Expected: exit 0 and only the empty-migration comment.

- [ ] **Step 4: Manual smoke with curl**

Run: `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas JWT_SECRET=0123456789abcdef0123456789abcdef npm run build && npm run start:prod` and check:
`curl -s http://localhost:4000/api/v1/health` → `success: true`, `database: "connected"`;
login of `admin@quejas.local`, `soporte@quejas.local`, `se@quejas.local` (client `admin`) and `ciudadano@quejas.local` (client `app`) → 200 envelope with tokens;
`curl -s -H "Authorization: Bearer <token>" http://localhost:4000/api/v1/auth/me | grep -i password` → no match (passwordHash never returned).
Stop the server.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore(api): final verification of typecheck, lint, unit, e2e and prisma migrate diff"
```
