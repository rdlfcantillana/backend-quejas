import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService, REFRESH_COOKIE, REFRESH_TTL_MS } from './auth.service';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  LogoutDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateMeDto,
  VerifyResetCodeDto,
} from './auth.dto';
import { Public } from '../../common/decorators/public.decorator';
import { AllowPasswordChange } from '../../common/decorators/allow-password-change.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PasswordChangeGuard } from '../../common/guards/password-change.guard';
import { FORGOT_PASSWORD_MESSAGE } from './password-reset.util';

const LOGIN_LIMIT = parseInt(process.env.LOGIN_THROTTLE_LIMIT || '10', 10);
const REGISTER_LIMIT = parseInt(process.env.REGISTER_THROTTLE_LIMIT || '5', 10);
const FORGOT_LIMIT = parseInt(
  process.env.FORGOT_PASSWORD_THROTTLE_LIMIT || '3',
  10,
);
const VERIFY_RESET_LIMIT = parseInt(
  process.env.VERIFY_RESET_THROTTLE_LIMIT || '10',
  10,
);
const RESET_PASSWORD_LIMIT = parseInt(
  process.env.RESET_PASSWORD_THROTTLE_LIMIT || '10',
  10,
);
const PASSWORD_RESET_WINDOW_MS = 15 * 60 * 1000;

function refreshCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/api/v1/auth',
    maxAge: REFRESH_TTL_MS,
  };
}

function clearRefreshCookieOptions() {
  const { httpOnly, sameSite, secure, path } = refreshCookieOptions();
  return { httpOnly, sameSite, secure, path };
}

function wrap<T>(message: string, data: T) {
  return { success: true as const, message, data };
}

function cookieToken(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  return cookies?.[REFRESH_COOKIE];
}

@Controller('auth')
@UseGuards(JwtAuthGuard, RolesGuard, PasswordChangeGuard)
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  @Public()
  @HttpCode(201)
  @Throttle({ default: { limit: REGISTER_LIMIT, ttl: 60_000 } })
  async register(@Body() dto: RegisterDto) {
    const user = await this.authService.register(dto);
    return { message: 'Cuenta creada correctamente', user };
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: LOGIN_LIMIT, ttl: 60_000 } })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const client = dto.client ?? 'admin';
    const session = await this.authService.login(dto);
    if (client !== 'app') {
      res.cookie(REFRESH_COOKIE, session.refreshToken, refreshCookieOptions());
    }
    return wrap('Inicio de sesión exitoso', session);
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Body() dto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken ?? cookieToken(req) ?? '';
    const session = await this.authService.refresh(token);
    res.cookie(REFRESH_COOKIE, session.refreshToken, refreshCookieOptions());
    return wrap('Sesión renovada', session);
  }

  @Post('logout')
  @HttpCode(200)
  @AllowPasswordChange()
  async logout(
    @Req() req: Request,
    @Body() dto: LogoutDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto?.refreshToken ?? cookieToken(req);
    await this.authService.logout(token);
    res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions());
    return { message: 'Sesión cerrada' };
  }

  @Get('me')
  @AllowPasswordChange()
  async me(@CurrentUser('id') userId: string) {
    return this.authService.me(userId);
  }

  @Patch('me')
  async updateMe(@CurrentUser('id') userId: string, @Body() dto: UpdateMeDto) {
    return this.authService.updateMe(userId, dto);
  }

  @Patch('change-password')
  @AllowPasswordChange()
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.changePassword(userId, dto);
    res.cookie(REFRESH_COOKIE, session.refreshToken, refreshCookieOptions());
    return wrap('Contraseña actualizada correctamente', session);
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(200)
  @Throttle({
    default: { limit: FORGOT_LIMIT, ttl: PASSWORD_RESET_WINDOW_MS },
  })
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    await this.authService.forgotPassword(dto.email, req.ip);
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  @Post('verify-reset-code')
  @Public()
  @HttpCode(200)
  @Throttle({
    default: { limit: VERIFY_RESET_LIMIT, ttl: PASSWORD_RESET_WINDOW_MS },
  })
  async verifyResetCode(@Body() dto: VerifyResetCodeDto) {
    const result = await this.authService.verifyResetCode(dto.email, dto.code);
    return wrap('Código verificado correctamente', {
      resetToken: result.resetToken,
    });
  }

  @Post('reset-password')
  @Public()
  @HttpCode(200)
  @Throttle({
    default: { limit: RESET_PASSWORD_LIMIT, ttl: PASSWORD_RESET_WINDOW_MS },
  })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto.token, dto.newPassword);
    return { message: 'Contraseña actualizada correctamente' };
  }
}
