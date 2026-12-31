import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-codes';

export interface AppExceptionParams {
  code: ErrorCode;
  details?: Record<string, unknown>;
}

export class AppException extends HttpException {
  public readonly code: ErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(message: string, status: HttpStatus, params: AppExceptionParams) {
    super(message, status);
    this.code = params.code;
    this.details = params.details;
  }
}
