process.env.TZ = process.env.TZ || 'America/Caracas';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NextFunction, Request, Response } from 'express';
import * as fs from 'fs';
import helmet from 'helmet';
import { IncomingMessage } from 'http';
import * as path from 'path';
import { pinoHttp } from 'pino-http';
import { v4 as uuidv4 } from 'uuid';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { AuthenticatedUser } from './common/decorators/current-user.decorator';
import { buildCspDirectives } from './common/security/csp';

/** Request de Express enriquecido por pino-http y por el guard JWT. */
type LoggedRequest = IncomingMessage & {
  requestId?: string;
  user?: AuthenticatedUser;
};

function parseOrigins(...values: Array<string | undefined>): string[] {
  return values
    .flatMap((value) => (value ?? '').split(','))
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

function shouldServeAdmin(env: NodeJS.ProcessEnv): boolean {
  if (env.SERVE_ADMIN_STATIC === 'true') return true;
  if (env.SERVE_ADMIN_STATIC === undefined && env.NODE_ENV === 'production') {
    return true;
  }
  return false;
}

export async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  configureApp(app);

  // `upgrade-insecure-requests` solo se emite si se sirve por HTTPS: Safari no
  // ignora esa directiva en localhost (Chromium sí) y, con el backend en HTTP,
  // pide el bundle y el manifest por HTTPS y deja la app en blanco.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: buildCspDirectives(process.env),
      },
    }),
  );

  app.use(
    pinoHttp({
      level: process.env.LOG_LEVEL || 'info',
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          'req.body.password',
          'req.body.currentPassword',
          'req.body.newPassword',
          'req.body.refreshToken',
        ],
        censor: '[REDACTED]',
      },
      genReqId: (req) => {
        const id: string =
          typeof req.id === 'string' && req.id ? req.id : uuidv4();
        (req as LoggedRequest).requestId = id;
        return id;
      },
      autoLogging: {
        ignore: (req) => req.url === '/api/v1/health',
      },
      customProps: (req) => {
        const user = (req as LoggedRequest).user;
        return {
          userId: user?.id,
        };
      },
      ...(process.env.NODE_ENV === 'production'
        ? {}
        : {
            transport: {
              target: 'pino-pretty',
              options: {
                translateTime: 'SYS:HH:MM:ss',
                ignore: 'pid,hostname',
              },
            },
          }),
    }),
  );

  const origins = parseOrigins(
    process.env.FRONTEND_URL,
    process.env.ADMIN_ORIGINS,
  );
  app.enableCors({
    origin: origins.length > 0 ? origins : ['http://localhost:5173'],
    credentials: true,
  });

  if (shouldServeAdmin(process.env)) {
    const adminDist =
      process.env.ADMIN_DIST || path.join(process.cwd(), '..', 'admin', 'dist');

    if (fs.existsSync(adminDist)) {
      app.useStaticAssets(adminDist, {
        setHeaders: (res: Response, filePath: string) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=31536000, immutable',
            );
          } else if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
        },
      });

      const indexHtml = path.join(adminDist, 'index.html');
      if (fs.existsSync(indexHtml)) {
        app.use((req: Request, res: Response, next: NextFunction) => {
          if (req.path === '/api' || req.path.startsWith('/api/')) {
            return next();
          }
          if (req.accepts('html') && !req.path.includes('.')) {
            res.sendFile(indexHtml);
            return;
          }
          next();
        });
      }
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Línea de Quejas API')
      .setDescription('API de gestión de quejas ciudadanas')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(process.env.PORT || 4000);
}

if (require.main === module) {
  void bootstrap();
}
