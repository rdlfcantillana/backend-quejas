import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { AppException } from '../exceptions/app.exception';
import { ValidationException } from '../exceptions/validation.exception';
import { ErrorCode } from '../exceptions/error-codes';
import { AuthenticatedRequest } from '../decorators/current-user.decorator';
import { IP_RATE_LIMIT_MESSAGE } from '../security/rate-limit';

interface ErrorBody {
  success: false;
  message: string;
  error: {
    code: ErrorCode;
    timestamp: string;
    requestId?: string;
    details?: Record<string, unknown>;
    fields?: Array<{ field: string; message: string; code: string }>;
  };
}

/**
 * Errores de Prisma traducidos a respuestas públicas. Los códigos sin entrada
 * aquí caen al genérico: nunca se devuelve el mensaje original del ORM.
 */
const PRISMA_ERRORS: Record<
  string,
  { status: number; message: string; code: ErrorCode }
> = {
  P2002: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Ya existe un registro con esos datos',
    code: ErrorCode.DATABASE_DUPLICATE,
  },
  P2025: {
    status: HttpStatus.BAD_REQUEST,
    message: 'El registro no fue encontrado',
    code: ErrorCode.DATABASE_NOT_FOUND,
  },
  P2003: {
    status: HttpStatus.CONFLICT,
    message: 'No se puede completar: el registro tiene datos asociados',
    code: ErrorCode.DATABASE_CONSTRAINT,
  },
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<AuthenticatedRequest>();
    const requestId = request.requestId;

    const timestamp = new Date().toISOString();

    const body = this.buildErrorBody(exception, timestamp, requestId);

    response.status(this.getHttpStatus(exception)).json(body);
  }

  private buildErrorBody(
    exception: unknown,
    timestamp: string,
    requestId?: string,
  ): ErrorBody {
    if (exception instanceof ValidationException) {
      return {
        success: false,
        message: exception.message,
        error: {
          code: ErrorCode.VALIDATION_ERROR,
          timestamp,
          requestId,
          fields: exception.fields,
        },
      };
    }

    if (exception instanceof AppException) {
      return {
        success: false,
        message: exception.message,
        error: {
          code: exception.code,
          timestamp,
          requestId,
          details: exception.details,
        },
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res: unknown = exception.getResponse();

      if (status === 429) {
        return {
          success: false,
          message: this.rateLimitMessage(exception, res),
          error: { code: ErrorCode.RATE_LIMITED, timestamp, requestId },
        };
      }

      let message = exception.message;
      const code = this.statusToCode(status);

      if (typeof res === 'string') {
        message = res;
      } else if (this.hasMessage(res)) {
        const rawMessage = res.message;
        if (typeof rawMessage === 'string') {
          message = rawMessage;
        }
        if (Array.isArray(rawMessage)) {
          const fields = rawMessage.map((msg: unknown) => {
            const text = typeof msg === 'string' ? msg : String(msg);
            if (typeof msg === 'string' && msg.includes('|')) {
              const [field, errorMsg] = msg.split('|');
              return {
                field: field.trim(),
                message: errorMsg.trim(),
                code: 'INVALID_FORMAT',
              };
            }
            return { field: 'general', message: text, code: 'INVALID_VALUE' };
          });
          return {
            success: false,
            message: 'Error de validación',
            error: {
              code: ErrorCode.VALIDATION_ERROR,
              timestamp,
              requestId,
              fields,
            },
          };
        }
      }

      return {
        success: false,
        message,
        error: { code, timestamp, requestId },
      };
    }

    if (exception instanceof Error) {
      const prismCode = this.getErrorCode(exception);

      if (this.isPrismaError(exception)) {
        const mapped = prismCode ? PRISMA_ERRORS[prismCode] : undefined;

        this.logger.error(
          `Error Prisma ${prismCode ?? exception.name}: ${exception.message}`,
          exception.stack,
        );

        if (!mapped) {
          return {
            success: false,
            message: 'Error interno del servidor',
            error: { code: ErrorCode.INTERNAL_ERROR, timestamp, requestId },
          };
        }

        return {
          success: false,
          message: mapped.message,
          error: { code: mapped.code, timestamp, requestId },
        };
      }

      this.logger.error(
        `Error no manejado: ${exception.message}`,
        exception.stack,
      );

      return {
        success: false,
        message:
          process.env.NODE_ENV === 'production'
            ? 'Error interno del servidor'
            : exception.message,
        error: { code: ErrorCode.INTERNAL_ERROR, timestamp, requestId },
      };
    }

    this.logger.error(`Excepción desconocida: ${String(exception)}`);

    return {
      success: false,
      message: 'Error interno del servidor',
      error: { code: ErrorCode.INTERNAL_ERROR, timestamp, requestId },
    };
  }

  private getHttpStatus(exception: unknown): number {
    if (exception instanceof HttpException) {
      return exception.getStatus();
    }
    if (this.isPrismaError(exception)) {
      const code = this.getErrorCode(exception);
      const status = code ? PRISMA_ERRORS[code]?.status : undefined;
      return status ?? HttpStatus.INTERNAL_SERVER_ERROR;
    }
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  /** Código de error de Prisma (`P2002`, `P2025`, ...) sin recurrir a `any`. */
  private getErrorCode(exception: unknown): string | undefined {
    if (exception === null || typeof exception !== 'object') {
      return undefined;
    }
    const candidate: unknown =
      'code' in exception ? (exception as { code?: unknown }).code : undefined;
    if (typeof candidate !== 'string') return undefined;
    return /^P\d{4}$/.test(candidate) ? candidate : undefined;
  }

  /**
   * Reconoce también errores de Prisma sin `code` (validación, inicialización):
   * sus mensajes describen rutas y consultas internas.
   */
  private isPrismaError(exception: unknown): boolean {
    if (this.getErrorCode(exception)) return true;
    if (exception === null || typeof exception !== 'object') return false;
    const name = (exception as { name?: unknown }).name;
    return typeof name === 'string' && name.startsWith('PrismaClient');
  }

  private rateLimitMessage(exception: HttpException, res: unknown): string {
    let raw: string | undefined;
    if (typeof res === 'string') {
      raw = res;
    } else if (this.hasMessage(res) && typeof res.message === 'string') {
      raw = res.message;
    } else if (typeof exception.message === 'string') {
      raw = exception.message;
    }

    if (!raw || !raw.trim() || raw.includes('ThrottlerException')) {
      return IP_RATE_LIMIT_MESSAGE;
    }
    return raw;
  }

  private hasMessage(value: unknown): value is { message: unknown } {
    return (
      value !== null &&
      typeof value === 'object' &&
      'message' in value &&
      Boolean(value.message)
    );
  }

  private statusToCode(status: number): ErrorCode {
    switch (status) {
      case 400:
        return ErrorCode.VALIDATION_ERROR;
      case 401:
        return ErrorCode.INVALID_CREDENTIALS;
      case 403:
        return ErrorCode.FORBIDDEN;
      case 404:
        return ErrorCode.NOT_FOUND;
      case 409:
        return ErrorCode.CONFLICT;
      case 429:
        return ErrorCode.RATE_LIMITED;
      default:
        return ErrorCode.INTERNAL_ERROR;
    }
  }
}
