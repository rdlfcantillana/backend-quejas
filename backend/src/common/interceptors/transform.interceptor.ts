import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { sanitizeResponse } from '../utils/sanitize.util';

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  meta?: unknown;
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ApiResponse<T>
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<ApiResponse<T>> {
    return next.handle().pipe(
      map((result: unknown): ApiResponse<T> => {
        // Los archivos se envían tal cual: envolverlos en JSON los corrompe.
        if (result instanceof StreamableFile) {
          return result as unknown as ApiResponse<T>;
        }

        if (
          result !== null &&
          typeof result === 'object' &&
          'success' in result
        ) {
          return result as ApiResponse<T>;
        }

        const response: ApiResponse<T> = {
          success: true,
          message: 'Operación realizada correctamente',
        };

        if (result === null || result === undefined) {
          return response;
        }

        if (Array.isArray(result)) {
          return { ...response, data: sanitizeResponse(result) as T };
        }

        if (typeof result === 'object') {
          const { data, meta, message, ...rest } = result as Record<
            string,
            unknown
          >;

          if (data !== undefined) {
            response.data = sanitizeResponse(data) as T;
          } else {
            response.data = sanitizeResponse(rest) as T;
          }

          if (meta !== undefined) {
            response.meta = sanitizeResponse(meta);
          }

          if (typeof message === 'string') {
            response.message = message;
          }
        }

        return response;
      }),
    );
  }
}
