# Plataforma de Quejas Ciudadanas — API

API REST para la gestión de quejas ciudadanas: autenticación con rotación de refresh tokens y recuperación de contraseña por código, quejas con flujo por roles (`ADMIN`, `SUPPORT`, `SE`, `CIUDADANO`), tipos de queja, respuestas, notificaciones, bitácora de auditoría y health check.

Stack: Node 22, TypeScript 5.7, NestJS 11, Prisma 7 con adapter MariaDB, MySQL 8, JWT, bcryptjs, class-validator, Jest + Supertest y Docker.

## Arquitectura de carpetas

```
backend/
├── prisma/                 # schema.prisma, migraciones y seed
├── scripts/                # migración idempotente Mongo -> MySQL y mappers
├── src/
│   ├── common/             # envelope, filtros, guards, decoradores, paginación
│   ├── config/             # Prisma (adapter MariaDB) y configuración
│   └── modules/
│       ├── auth/           # login, registro, refresh, reset por código
│       ├── email/          # envío SMTP con nodemailer
│       ├── users/          # perfil, usuarios y empleados
│       ├── complaints/     # quejas, tipos, respuestas, asignación y transiciones
│       ├── notifications/  # notificaciones por usuario
│       ├── audit/          # bitácora de auditoría
│       └── health/         # GET /api/v1/health
├── test/                   # suites e2e (base de datos quejas_test)
└── Dockerfile              # imagen de producción con migraciones opcionales

admin/                      # SPA administrativa (plan aparte; se sirve en producción con SERVE_ADMIN_STATIC)
docs/                       # spec, plan y reportes de implementación
docker-compose.yml          # MySQL 8 en 13308 y Mailpit opcional
.env.example                # variables de compose y API
```

## Requisitos

- Node 22
- Docker y Docker Compose

## Arranque local

```bash
docker compose up -d db
cp backend/.env.example backend/.env
cd backend
npm install
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev
```

La API queda en `http://localhost:4000/api/v1` (Swagger en `http://localhost:4000/api/docs` cuando `NODE_ENV !== production`). Antes de levantar la API, ajusta `JWT_SECRET` en `backend/.env` con un valor de al menos 32 caracteres, por ejemplo `openssl rand -hex 32`.

## Credenciales semilla

El seed crea los tipos de queja (`Alumbrado`, `Aseo y basura`, `Vías y aceras`, `Agua`, `Ruidos`, `Otros`) y estas cuentas:

| Correo | Contraseña | Rol | Nombre | Apellido | CI |
|---|---|---|---|---|---|
| `admin@quejas.local` | `Admin12345!` | `ADMIN` | `Admin` | `Quejas` | `10000001` |
| `soporte@quejas.local` | `Soporte12345!` | `SUPPORT` | `Soporte` | `Quejas` | `10000002` |
| `se@quejas.local` | `Agente12345!` | `SE` | `Agente` | `SE` | `10000003` |
| `ciudadano@quejas.local` | `Ciudadano12345!` | `CIUDADANO` | `Ciudadano` | `Demo` | `12345678` |

El login usa `client: "admin"` para cuentas `ADMIN`/`SUPPORT`/`SE` y `client: "app"` para `CIUDADANO`.

## Comandos de verificación

Ejecutar desde `backend/`:

```bash
npm run typecheck
npm run lint
npx jest --silent
```

Pruebas e2e contra la base `quejas_test` (crear la base si no existe: `docker exec backend-quejas-db-1 mysql -uroot -pdev -e "CREATE DATABASE IF NOT EXISTS quejas_test"`):

```bash
docker compose up -d db
DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test npx prisma migrate deploy
DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test \
JWT_SECRET=0123456789abcdef0123456789abcdef \
LOGIN_THROTTLE_LIMIT=1000 REGISTER_THROTTLE_LIMIT=1000 \
FORGOT_PASSWORD_THROTTLE_LIMIT=1000 VERIFY_RESET_THROTTLE_LIMIT=1000 \
RESET_PASSWORD_THROTTLE_LIMIT=1000 \
npm run test:e2e
```

Verificar que las migraciones coinciden con el schema (debe salir 0 y solo el comentario de migración vacía):

```bash
DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test \
npx prisma migrate diff \
  --from-config-datasource \
  --to-schema prisma/schema.prisma \
  --script \
  --exit-code
```

## Migración de datos Mongo -> MySQL

El script es idempotente (omite lo que ya existe por clave natural) y soporta `--dry-run`:

```bash
cd backend
MONGO_URI=mongodb://127.0.0.1:27017/quejas \
DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas \
npx tsx scripts/migrate-mongo.ts --dry-run

MONGO_URI=mongodb://127.0.0.1:27017/quejas \
DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas \
npx tsx scripts/migrate-mongo.ts
```

## Despliegue en Railway

- Servicio `backend` construido desde `backend/Dockerfile`.
- Variables mínimas: `DATABASE_URL` (MySQL de Railway), `JWT_SECRET`, `NODE_ENV=production`, `SERVE_ADMIN_STATIC=true`, `FRONTEND_URL` y `RUN_MIGRATIONS=true` (una sola réplica; con más réplicas, desactivarlo y correr las migraciones aparte).
- El contenedor ejecuta `prisma migrate deploy` en el arranque solo si `RUN_MIGRATIONS=true`.

## Mailpit (desarrollo de correos)

```bash
docker compose --profile mail up -d
```

UI en `http://localhost:8025`; SMTP en `127.0.0.1:1025` (valores por defecto de `backend/.env.example`).
