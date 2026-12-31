import 'reflect-metadata';
import { IsEmail, MinLength } from 'class-validator';
import { createValidationPipe } from './validation.pipe';
import { ValidationException } from '../exceptions/validation.exception';

class TestDto {
  @IsEmail()
  email: string;

  @MinLength(10)
  description: string;
}

describe('createValidationPipe', () => {
  it('devuelve campos con mensajes en español y códigos', async () => {
    const pipe = createValidationPipe();

    let caught: unknown;
    try {
      await pipe.transform(
        { email: 'no-es-email', description: 'corta' },
        { type: 'body', metatype: TestDto, data: undefined },
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ValidationException);
    const fields = (caught as ValidationException).fields;
    expect(fields).toEqual(
      expect.arrayContaining([
        {
          field: 'email',
          message: 'El formato del email no es válido',
          code: 'INVALID_FORMAT',
        },
        {
          field: 'description',
          message: 'Debe tener al menos 10 caracteres',
          code: 'MIN_LENGTH',
        },
      ]),
    );
  });
});
