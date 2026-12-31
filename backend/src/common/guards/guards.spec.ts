import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';
import { PasswordChangeGuard } from './password-change.guard';
import { AppException } from '../exceptions/app.exception';
import { ErrorCode } from '../exceptions/error-codes';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ALLOW_PASSWORD_CHANGE_KEY } from '../decorators/allow-password-change.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';

function context(user?: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

function reflector(values: Record<string, unknown>): Reflector {
  return {
    getAllAndOverride: jest.fn((key: string) => values[key]),
  } as unknown as Reflector;
}

describe('guards', () => {
  it('JwtAuthGuard deja pasar rutas @Public', () => {
    const guard = new JwtAuthGuard(reflector({ [IS_PUBLIC_KEY]: true }));

    expect(guard.canActivate(context())).toBe(true);
  });

  it('JwtAuthGuard lanza 401 Token inválido o expirado sin usuario', () => {
    const guard = new JwtAuthGuard(reflector({}));
    let error: unknown;

    try {
      guard.handleRequest(undefined, false);
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).message).toBe(
      'Token inválido o expirado',
    );
    expect((error as UnauthorizedException).getStatus()).toBe(401);
  });

  it('RolesGuard lanza 403 si el rol no está permitido', () => {
    const guard = new RolesGuard(reflector({ [ROLES_KEY]: ['ADMIN'] }));

    expect(() => guard.canActivate(context({ role: 'CIUDADANO' }))).toThrow(
      ForbiddenException,
    );
  });

  it('PasswordChangeGuard lanza 403 PASSWORD_CHANGE_REQUIRED con mustChangePassword=true', () => {
    const guard = new PasswordChangeGuard(reflector({}));
    let error: unknown;

    try {
      guard.canActivate(context({ mustChangePassword: true }));
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(AppException);
    const appError = error as AppException;
    expect(appError.getStatus()).toBe(403);
    expect(appError.code).toBe(ErrorCode.PASSWORD_CHANGE_REQUIRED);
    expect(appError.message).toBe(
      'Debes cambiar tu contraseña antes de continuar',
    );
  });

  it('PasswordChangeGuard deja pasar @AllowPasswordChange', () => {
    const guard = new PasswordChangeGuard(
      reflector({ [ALLOW_PASSWORD_CHANGE_KEY]: true }),
    );

    expect(guard.canActivate(context({ mustChangePassword: true }))).toBe(true);
  });
});
