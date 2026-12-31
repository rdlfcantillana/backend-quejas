const DEFAULT_ORIGINS = ['http://localhost:5173'];

export function parseOrigins(...values: Array<string | undefined>): string[] {
  return values
    .flatMap((value) => (value ?? '').split(','))
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export function resolveCorsOrigins(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const origins = parseOrigins(env.FRONTEND_URL, env.ADMIN_ORIGINS);
  return origins.length > 0 ? origins : DEFAULT_ORIGINS;
}
