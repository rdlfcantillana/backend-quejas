import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { NextFunction, Request, Response } from 'express';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { createValidationPipe } from './common/pipes/validation.pipe';
import { parseTrustProxy } from './common/utils/trust-proxy.util';

export function configureApp(
  app: INestApplication,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const expressApp = app as NestExpressApplication;

  app.setGlobalPrefix('api/v1');
  expressApp.set('trust proxy', parseTrustProxy(env.TRUST_PROXY));

  app.use(cookieParser());
  app.use(compression());

  // Las respuestas de la API nunca se cachean: un refetch inmediato tras crear
  // o modificar un recurso debe recibir la versión nueva.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new TransformInterceptor());
}
