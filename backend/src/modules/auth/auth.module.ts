import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { requireJwtSecret } from '../../common/utils/env.util';
import { EmailModule } from '../email/email.module';
import { SettingsModule } from '../settings/settings.module';
import { AuthController } from './auth.controller';
import { AuthService, ACCESS_TOKEN_TTL } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { PasswordResetCleanupService } from './password-reset-cleanup.service';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({
      secret: requireJwtSecret(),
      signOptions: { expiresIn: ACCESS_TOKEN_TTL },
    }),
    EmailModule,
    SettingsModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, PasswordResetCleanupService],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
