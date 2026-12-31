import { HttpStatus, Injectable, Logger, Optional } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../config/prisma.service';
import { EmailService } from '../email/email.service';
import { SettingsService } from '../settings/settings.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { hashToken } from '../../common/utils/token.util';
import { Role } from '../../../generated/client';
import {
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} from '../../common/security/password-policy';
import {
  ChangePasswordDto,
  LoginDto,
  RegisterDto,
  UpdateMeDto,
} from './auth.dto';
import {
  FORGOT_PASSWORD_MESSAGE,
  INVALID_CODE_MESSAGE,
  INVALID_TOKEN_MESSAGE,
  RESET_CODE_MAX_ATTEMPTS,
  RESET_CODE_TTL_MS,
  RESET_TOKEN_TTL_MS,
  generateResetCode,
  generateResetToken,
  hashResetCode,
  hashResetToken,
  resetCodeMatches,
} from './password-reset.util';

export const ACCESS_TOKEN_TTL = '15m';
export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MS = 15 * 60 * 1000;
export const BCRYPT_ROUNDS = 12;
export const REFRESH_COOKIE = 'ql_rt';
// Valor aleatorio de descarte (no es una credencial) para ejecutar bcrypt con
// el mismo costo cuando el usuario no existe y no delatar cuentas por tiempo.
export const DUMMY_PASSWORD_HASH =
  '$2b$12$1dhYddRSOV5qt8UYRrMIB.u6cyk79gd0hWcZaf0qNQGoeBGVRed3a';

const INVALID_CREDENTIALS_MESSAGE = 'Credenciales inválidas';
const ACCOUNT_DISABLED_MESSAGE =
  'Esta cuenta está desactivada; contacta al administrador';
const ACCOUNT_LOCKED_MESSAGE =
  'Demasiados intentos fallidos. Intenta de nuevo en 15 minutos';
const REFRESH_INVALID_MESSAGE = 'Sesión expirada. Inicia sesión de nuevo';

export type ClientKind = 'admin' | 'app';

export interface PublicUser {
  id: string;
  name: string;
  lastname: string;
  ci: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

interface SessionUser {
  id: string;
  name: string;
  lastname: string;
  ci: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private emailService: EmailService,
    @Optional() private settings?: SettingsService,
  ) {}

  private serializeUser(user: SessionUser): PublicUser {
    return {
      id: user.id,
      name: user.name,
      lastname: user.lastname,
      ci: user.ci,
      email: user.email,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    };
  }

  /**
   * Reserva un intento de login bajo el bloqueo de la fila del usuario. El
   * incremento ocurre antes de comparar la contraseña: como máximo 5
   * peticiones simultáneas llegan a bcrypt y la 6.ª ya ve el tope.
   */
  private async reserveLoginAttempt(userId: string): Promise<{
    allowed: boolean;
    attemptNumber: number;
    exists: boolean;
  }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { failedLoginAttempts: true, lockedUntil: true },
      });
      if (!user) {
        return { allowed: false, attemptNumber: 0, exists: false };
      }

      const now = new Date();
      if (user.lockedUntil && user.lockedUntil > now) {
        return {
          allowed: false,
          attemptNumber: user.failedLoginAttempts ?? 0,
          exists: true,
        };
      }

      const attempts = user.failedLoginAttempts ?? 0;
      if (attempts >= MAX_FAILED_ATTEMPTS) {
        await tx.user.update({
          where: { id: userId },
          data: { lockedUntil: new Date(now.getTime() + LOCK_MS) },
        });
        return { allowed: false, attemptNumber: attempts, exists: true };
      }

      const attemptNumber = attempts + 1;
      await tx.user.update({
        where: { id: userId },
        data: { failedLoginAttempts: attemptNumber },
      });
      return { allowed: true, attemptNumber, exists: true };
    });
  }

  private invalidCredentials(): AppException {
    return new AppException(
      INVALID_CREDENTIALS_MESSAGE,
      HttpStatus.UNAUTHORIZED,
      { code: ErrorCode.INVALID_CREDENTIALS },
    );
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const client: ClientKind = dto.client ?? 'admin';
    const identifier = dto.identifier.trim();
    const lookup = identifier.includes('@')
      ? { email: identifier.toLowerCase() }
      : /^\d+$/.test(identifier)
        ? { ci: identifier }
        : null;

    const user = lookup
      ? await this.prisma.user.findUnique({ where: lookup })
      : null;

    if (!user) {
      await bcrypt.compare(dto.password, DUMMY_PASSWORD_HASH);
      throw this.invalidCredentials();
    }

    // Cuenta soft-deleted o inactiva: se compara contra un hash de descarte
    // para no revelar existencia/estado y solo se responde 403 si coincide
    // (en la práctica nunca); el caso normal es el 401 genérico.
    if (user.deletedAt != null || user.isActive === false) {
      const matchesDummy = await bcrypt.compare(
        dto.password,
        DUMMY_PASSWORD_HASH,
      );
      if (!matchesDummy) {
        throw this.invalidCredentials();
      }
      throw new AppException(ACCOUNT_DISABLED_MESSAGE, HttpStatus.FORBIDDEN, {
        code: ErrorCode.ACCOUNT_DISABLED,
      });
    }

    const reservation = await this.reserveLoginAttempt(user.id);
    if (!reservation.allowed) {
      if (!reservation.exists) {
        await bcrypt.compare(dto.password, DUMMY_PASSWORD_HASH);
        throw this.invalidCredentials();
      }
      // Cuenta bloqueada: la contraseña se verifica antes de revelar el
      // bloqueo; con contraseña incorrecta se devuelve el 401 genérico.
      const validWhileLocked = await bcrypt.compare(
        dto.password,
        user.passwordHash,
      );
      if (!validWhileLocked) {
        throw this.invalidCredentials();
      }
      throw new AppException(ACCOUNT_LOCKED_MESSAGE, HttpStatus.FORBIDDEN, {
        code: ErrorCode.ACCOUNT_LOCKED,
      });
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      if (reservation.attemptNumber >= MAX_FAILED_ATTEMPTS) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: 0,
            lockedUntil: new Date(Date.now() + LOCK_MS),
          },
        });
      }
      throw this.invalidCredentials();
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    if (client === 'admin' && user.role === 'CIUDADANO') {
      throw new AppException('Solo personal autorizado', HttpStatus.FORBIDDEN, {
        code: ErrorCode.FORBIDDEN,
      });
    }
    if (client === 'app' && user.role !== 'CIUDADANO') {
      throw new AppException(
        'Esta app es solo para ciudadanos',
        HttpStatus.FORBIDDEN,
        { code: ErrorCode.FORBIDDEN },
      );
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.issueSession(user);
  }

  private async issueSession(user: SessionUser): Promise<AuthSession> {
    const accessToken = this.jwtService.sign(
      { sub: user.id, role: user.role },
      { expiresIn: ACCESS_TOKEN_TTL },
    );
    const refreshToken = randomUUID();

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });

    return {
      accessToken,
      refreshToken,
      user: this.serializeUser(user),
    };
  }

  async refresh(refreshToken: string): Promise<AuthSession> {
    const tokenHash = hashToken(refreshToken);

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const stored = await tx.refreshToken.findUnique({
        where: { tokenHash },
      });

      if (!stored || stored.expiresAt <= now) {
        throw new AppException(
          REFRESH_INVALID_MESSAGE,
          HttpStatus.UNAUTHORIZED,
          { code: ErrorCode.REFRESH_INVALID },
        );
      }

      const consumed = await tx.refreshToken.deleteMany({
        where: { id: stored.id, expiresAt: { gt: now } },
      });
      if (consumed.count === 0) {
        throw new AppException(
          REFRESH_INVALID_MESSAGE,
          HttpStatus.UNAUTHORIZED,
          { code: ErrorCode.REFRESH_INVALID },
        );
      }

      const user = await tx.user.findUnique({
        where: { id: stored.userId },
      });
      if (!user || user.deletedAt != null || user.isActive === false) {
        throw new AppException(
          REFRESH_INVALID_MESSAGE,
          HttpStatus.UNAUTHORIZED,
          { code: ErrorCode.REFRESH_INVALID },
        );
      }

      const accessToken = this.jwtService.sign(
        { sub: user.id, role: user.role },
        { expiresIn: ACCESS_TOKEN_TTL },
      );
      const newRefreshToken = randomUUID();

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(newRefreshToken),
          expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        },
      });

      return {
        accessToken,
        refreshToken: newRefreshToken,
        user: this.serializeUser(user),
      };
    });
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.refreshToken.deleteMany({
      where: { tokenHash: hashToken(refreshToken) },
    });
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt != null) {
      throw new AppException('Usuario no encontrado', HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }
    return this.serializeUser(user);
  }

  async updateMe(userId: string, dto: UpdateMeDto): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt != null) {
      throw new AppException('Usuario no encontrado', HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }

    const data: {
      name?: string;
      lastname?: string;
      email?: string;
    } = {};

    if (dto.name !== undefined) data.name = dto.name;
    if (dto.lastname !== undefined) data.lastname = dto.lastname;

    if (dto.email !== undefined) {
      const email = dto.email.trim().toLowerCase();
      const existing = await this.prisma.user.findUnique({
        where: { email },
      });
      if (existing && existing.id !== userId) {
        throw new AppException(
          'Ya existe un usuario con ese email',
          HttpStatus.CONFLICT,
          { code: ErrorCode.CONFLICT },
        );
      }
      data.email = email;
    }

    if (Object.keys(data).length === 0) return this.serializeUser(user);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
    });
    return this.serializeUser(updated);
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<AuthSession> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt != null) {
      throw new AppException('Usuario no encontrado', HttpStatus.NOT_FOUND, {
        code: ErrorCode.NOT_FOUND,
      });
    }

    const isCurrentValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!isCurrentValid) {
      throw new AppException(
        'La contraseña actual no es correcta',
        HttpStatus.UNAUTHORIZED,
        { code: ErrorCode.INVALID_CREDENTIALS },
      );
    }

    if (!isStrongPassword(dto.newPassword)) {
      throw new AppException(PASSWORD_POLICY_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.VALIDATION_ERROR,
      });
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false },
    });
    await this.prisma.refreshToken.deleteMany({ where: { userId } });

    return this.issueSession({ ...user, mustChangePassword: false });
  }

  async register(dto: RegisterDto): Promise<PublicUser> {
    const email = dto.email.trim().toLowerCase();
    const ci = dto.ci.trim();

    if (!isStrongPassword(dto.password)) {
      throw new AppException(PASSWORD_POLICY_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.VALIDATION_ERROR,
      });
    }

    const existingEmail = await this.prisma.user.findUnique({
      where: { email },
    });
    if (existingEmail) {
      if (existingEmail.deletedAt != null) {
        throw new AppException(ACCOUNT_DISABLED_MESSAGE, HttpStatus.CONFLICT, {
          code: ErrorCode.CONFLICT,
        });
      }
      throw new AppException(
        'Ya existe un usuario con ese email',
        HttpStatus.CONFLICT,
        { code: ErrorCode.CONFLICT },
      );
    }

    const existingCi = await this.prisma.user.findUnique({ where: { ci } });
    if (existingCi) {
      if (existingCi.deletedAt != null) {
        throw new AppException(ACCOUNT_DISABLED_MESSAGE, HttpStatus.CONFLICT, {
          code: ErrorCode.CONFLICT,
        });
      }
      throw new AppException(
        'Ya existe un usuario con esa cédula',
        HttpStatus.CONFLICT,
        { code: ErrorCode.CONFLICT },
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        lastname: dto.lastname,
        ci,
        email,
        passwordHash,
        role: Role.CIUDADANO,
        mustChangePassword: false,
      },
    });

    return this.serializeUser(user);
  }

  async forgotPassword(
    email: string,
    requestedIp: string | undefined,
  ): Promise<void> {
    const normalized = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalized },
    });

    if (!user || user.deletedAt != null || user.isActive === false) {
      return;
    }

    const now = new Date();
    await this.prisma.passwordReset.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    });

    const code = generateResetCode();
    await this.prisma.passwordReset.create({
      data: {
        userId: user.id,
        codeHash: hashResetCode(code),
        codeExpiresAt: new Date(now.getTime() + RESET_CODE_TTL_MS),
        requestedIp: requestedIp ?? null,
      },
    });

    let orgName = '';
    if (this.settings) {
      try {
        orgName = await this.settings.getOrgName();
      } catch (error) {
        this.logger.warn(
          `No se pudo leer el nombre de la entidad: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    try {
      if (orgName.trim() !== '') {
        await this.emailService.sendPasswordResetCode(
          user.email,
          code,
          10,
          orgName,
        );
      } else {
        await this.emailService.sendPasswordResetCode(user.email, code, 10);
      }
    } catch (error) {
      this.logger.warn(
        `No se pudo enviar el código de recuperación: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async verifyResetCode(
    email: string,
    code: string,
  ): Promise<{ resetToken: string }> {
    const normalized = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalized },
    });
    if (!user || user.deletedAt != null || user.isActive === false) {
      throw new AppException(INVALID_CODE_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.INVALID_RESET_CODE,
      });
    }

    const now = new Date();
    const record = await this.prisma.passwordReset.findFirst({
      where: {
        userId: user.id,
        consumedAt: null,
        codeExpiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!record || record.codeAttempts >= RESET_CODE_MAX_ATTEMPTS) {
      throw new AppException(INVALID_CODE_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.INVALID_RESET_CODE,
      });
    }

    if (!resetCodeMatches(code, record.codeHash)) {
      await this.prisma.passwordReset.update({
        where: { id: record.id },
        data: { codeAttempts: { increment: 1 } },
      });
      throw new AppException(INVALID_CODE_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.INVALID_RESET_CODE,
      });
    }

    const resetToken = generateResetToken();
    const tokenHash = hashResetToken(resetToken);
    await this.prisma.passwordReset.update({
      where: { id: record.id },
      data: {
        consumedAt: now,
        codeExpiresAt: new Date(0),
        tokenHash,
        tokenExpiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MS),
      },
    });

    return { resetToken };
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const now = new Date();
    const record = await this.prisma.passwordReset.findFirst({
      where: {
        tokenHash: hashResetToken(token),
        tokenExpiresAt: { gt: now },
        consumedAt: { not: null },
      },
    });

    if (!record) {
      throw new AppException(INVALID_TOKEN_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.INVALID_RESET_CODE,
      });
    }

    const owner = await this.prisma.user.findUnique({
      where: { id: record.userId },
    });
    if (!owner || owner.deletedAt != null || owner.isActive === false) {
      throw new AppException(INVALID_TOKEN_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.INVALID_RESET_CODE,
      });
    }

    if (!isStrongPassword(newPassword)) {
      throw new AppException(PASSWORD_POLICY_MESSAGE, HttpStatus.BAD_REQUEST, {
        code: ErrorCode.VALIDATION_ERROR,
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordReset.update({
        where: { id: record.id },
        data: { tokenExpiresAt: new Date(0) },
      });
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, mustChangePassword: false },
      });
      await tx.refreshToken.deleteMany({
        where: { userId: record.userId },
      });
    });
  }
}

export { FORGOT_PASSWORD_MESSAGE };
