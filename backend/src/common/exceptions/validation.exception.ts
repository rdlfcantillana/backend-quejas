import { HttpStatus } from '@nestjs/common';
import { AppException } from './app.exception';
import { ErrorCode } from './error-codes';

export interface FieldError {
  field: string;
  message: string;
  code: string;
}

export class ValidationException extends AppException {
  public readonly fields: FieldError[];

  constructor(message: string, fields: FieldError[]) {
    super(message, HttpStatus.BAD_REQUEST, {
      code: ErrorCode.VALIDATION_ERROR,
    });
    this.fields = fields;
  }
}
