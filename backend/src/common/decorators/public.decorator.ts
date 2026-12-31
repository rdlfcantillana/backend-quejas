import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marca una ruta/controlador como pública: omite JwtAuthGuard y RolesGuard
 * globales. Usar solo en endpoints que no requieren sesión.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
