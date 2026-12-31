import { PrismaMariaDb } from '@prisma/adapter-mariadb';

/**
 * Configuración del pool a partir de `mysql://usuario:clave@host:puerto/base`.
 *
 * `allowPublicKeyRetrieval` es necesario con MySQL 8 y el usuario
 * `caching_sha2_password` cuando la conexión no es TLS: el driver pide la clave
 * pública RSA al servidor para cifrar la contraseña.
 */
function poolConfig(databaseUrl: string) {
  const url = new URL(databaseUrl);
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, '')),
    allowPublicKeyRetrieval: true,
  };
}

/**
 * Driver adapter de Prisma 7 para MySQL/MariaDB (sin motor Rust).
 * Acepta la URL `mysql://...` o `mariadb://...`; el adapter normaliza ambos.
 */
export function createPrismaAdapter(databaseUrl?: string): PrismaMariaDb {
  const url = databaseUrl ?? process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL no está definida');
  return new PrismaMariaDb(poolConfig(url));
}
