# syntax=docker/dockerfile:1
# Imagen del API (NestJS 11 + Prisma 7). Node 22 = misma versión que CI.
# Etapas: base -> deps -> builder -> runner. El runtime no lleva devDependencies
# ni el compilador; solo dist/, prisma/ y el CLI de Prisma para migrar.

FROM node:22-alpine AS base
WORKDIR /app
# Prisma necesita libssl en musl; el CLI de migraciones también.
RUN apk add --no-cache openssl

# Dependencias (incluye devDependencies: se compila TypeScript aquí).
FROM base AS deps
COPY package*.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
# postinstall ejecuta `prisma generate` sobre ./prisma/schema.prisma
RUN npm ci

# Compilación. `nest build` copia generated/ a dist/generated (nest-cli.json).
FROM deps AS builder
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npx prisma generate \
 && npm run build \
 && test -f dist/generated/client.js \
 && test -f dist/src/main.js

# Runtime: solo dependencias de producción.
FROM base AS runner
ENV NODE_ENV=production \
    PORT=4000

# El entrypoint es de root (lo ejecuta el usuario `node`); /app se instala
# como `node` para no necesitar un chown masivo después (duplicaría el layer).
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
 && chmod +x /usr/local/bin/docker-entrypoint.sh \
 && chown -R node:node /app

USER node

COPY --chown=node:node package*.json ./
COPY --chown=node:node prisma ./prisma
COPY --chown=node:node prisma.config.ts ./
# --ignore-scripts evita el postinstall (el CLI de Prisma aún no existe).
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
# El CLI de Prisma es devDependency, pero `migrate deploy` lo necesita en runtime.
RUN npm install --omit=dev --no-save --no-audit --no-fund prisma@7.10.1 \
 && npm cache clean --force \
 && rm -rf /app/generated /app/node_modules/.cache

# npm ci omitió los scripts. Instalar el motor de migraciones al construir
# la imagen para que el primer arranque no dependa de internet.
RUN npm rebuild @prisma/engines \
 && test -x node_modules/@prisma/engines/schema-engine-* \
 && rm -rf /home/node/.cache/prisma

COPY --chown=node:node --from=builder /app/dist ./dist

EXPOSE 4000

# Liveness HTTP. No usa curl: `fetch` es nativo en Node 22.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/src/main"]
