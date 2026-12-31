import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../config/prisma.service';

/**
 * Retención de códigos de recuperación de contraseña.
 *
 * Reglas (no borrar códigos vigentes ni recién usados):
 * - Código no usado (`consumedAt = null`) con `codeExpiresAt` anterior a
 *   `now - 7 días`: se borra. Dentro de los 7 días se conserva como rastro
 *   para auditoría/límites de reenvío.
 * - Código usado (`consumedAt` no nulo) hace más de 30 días: se borra. Hasta
 *   entonces se conserva para el historial del flujo.
 *
 * Un código usado se rige SOLO por `consumedAt`: al emitir el token el flujo
 * pone `codeExpiresAt = new Date(0)`, así que aplicar la regla de expirados a
 * filas usadas las borraría a los 7 días en vez de a los 30.
 */
export const RESET_CODE_EXPIRED_RETENTION_DAYS = 7;
export const RESET_CODE_USED_RETENTION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class PasswordResetCleanupService {
  private readonly logger = new Logger(PasswordResetCleanupService.name);

  constructor(private prisma: PrismaService) {}

  /** Cron diario 03:20 hora de Venezuela. */
  @Cron('20 3 * * *', { timeZone: 'America/Caracas' })
  async handleDailyCleanup(): Promise<void> {
    const deleted = await this.cleanup();
    this.logger.debug(
      `Limpieza de códigos de recuperación: ${deleted} fila(s) borrada(s).`,
    );
  }

  /**
   * Borra códigos expirados hace más de `RESET_CODE_EXPIRED_RETENTION_DAYS`
   * (no usados) y usados hace más de `RESET_CODE_USED_RETENTION_DAYS`.
   * Devuelve cuántas filas eliminó. `now` inyectable para tests.
   */
  async cleanup(now: Date = new Date()): Promise<number> {
    const expiredCutoff = new Date(
      now.getTime() - RESET_CODE_EXPIRED_RETENTION_DAYS * DAY_MS,
    );
    const usedCutoff = new Date(
      now.getTime() - RESET_CODE_USED_RETENTION_DAYS * DAY_MS,
    );

    const { count } = await this.prisma.passwordReset.deleteMany({
      where: {
        OR: [
          { consumedAt: { lt: usedCutoff } },
          { consumedAt: null, codeExpiresAt: { lt: expiredCutoff } },
        ],
      },
    });

    return count;
  }
}
