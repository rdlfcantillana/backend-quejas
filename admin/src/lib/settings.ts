export const DEFAULT_ORG_NAME = 'Línea de Quejas';
export const ORG_NAME_MIN = 2;
export const ORG_NAME_MAX = 80;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SettingsInput {
  orgName: string;
  supportEmail: string;
}

export interface SettingsErrors {
  orgName?: string;
  supportEmail?: string;
}

/** Marca visible con fallback si la query aún carga o falla. */
export function orgNameOrDefault(
  settings?: { orgName?: string | null } | null,
): string {
  const value = settings?.orgName?.trim();
  return value ? value : DEFAULT_ORG_NAME;
}

export function validateSettingsInput(input: SettingsInput): SettingsErrors {
  const errors: SettingsErrors = {};
  const orgName = input.orgName.trim();
  if (orgName.length < ORG_NAME_MIN || orgName.length > ORG_NAME_MAX) {
    errors.orgName = `El nombre de la entidad debe tener entre ${ORG_NAME_MIN} y ${ORG_NAME_MAX} caracteres`;
  }
  const supportEmail = input.supportEmail.trim();
  if (supportEmail !== '' && !EMAIL_PATTERN.test(supportEmail)) {
    errors.supportEmail = 'Ingresa un correo electrónico válido';
  }
  return errors;
}

export function hasSettingsErrors(errors: SettingsErrors): boolean {
  return Boolean(errors.orgName || errors.supportEmail);
}
