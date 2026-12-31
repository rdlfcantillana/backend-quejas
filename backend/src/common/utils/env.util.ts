export function requireJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  const WEAK = 'change-this-in-production';

  if (!secret) {
    throw new Error(
      'JWT_SECRET no está definido en el entorno. El servidor no puede arrancar sin un secreto seguro.',
    );
  }

  if (secret === WEAK || secret.length < 32) {
    throw new Error(
      'JWT_SECRET es demasiado débil: debe tener al menos 32 caracteres y no ser el valor por defecto. Genera uno con: openssl rand -hex 32',
    );
  }

  return secret;
}
