#!/bin/sh
# Entrypoint del API.
#
# Migraciones condicionadas: con RUN_MIGRATIONS=true se aplica `prisma migrate
# deploy` ANTES de arrancar Nest. Si la migración falla, `set -e` corta y el
# contenedor NO arranca (el orquestador lo marca unhealthy/restarting).
#
# RIESGO CONOCIDO: dos réplicas arrancando a la vez ejecutan `migrate deploy`
# en paralelo. Prisma toma un advisory lock, pero un segundo proceso puede
# esperar y fallar por timeout. Con más de una réplica, deja RUN_MIGRATIONS=false
# y corre las migraciones en un job/one-shot previo al despliegue.
set -e

if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
  echo "[entrypoint] aplicando migraciones (prisma migrate deploy)"
  ./node_modules/.bin/prisma migrate deploy --schema=./prisma/schema.prisma
  echo "[entrypoint] migraciones aplicadas"
fi

exec "$@"
