import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { AppModule } from '../src/app.module';
import { PrismaModule } from '../src/config/prisma.module';
import { AuthModule } from '../src/modules/auth/auth.module';
import { AuditModule } from '../src/modules/audit/audit.module';
import { UsersModule } from '../src/modules/users/users.module';
import { ComplaintsModule } from '../src/modules/complaints/complaints.module';
import { NotificationsModule } from '../src/modules/notifications/notifications.module';
import { createValidationPipe } from '../src/common/pipes/validation.pipe';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      AppModule,
      PrismaModule,
      AuthModule,
      AuditModule,
      UsersModule,
      ComplaintsModule,
      NotificationsModule,
    ],
  }).compile();

  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new TransformInterceptor());
  await app.init();
  return app;
}
