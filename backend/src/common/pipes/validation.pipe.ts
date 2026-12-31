import { ValidationPipe, ValidationError } from '@nestjs/common';
import { ValidationException, FieldError } from '../exceptions';

function extractNumber(message: string): number | null {
  const match = message.match(/\d+/);
  return match ? parseInt(match[0]) : null;
}

function getSpanishMessage(constraint: string, defaultMessage: string): string {
  const num = extractNumber(defaultMessage);

  switch (constraint) {
    case 'isEmail':
      return 'El formato del email no es válido';
    case 'isString':
      return 'Debe ser texto';
    case 'isNumber':
      return 'Debe ser un número';
    case 'isNotEmpty':
      return 'Este campo es obligatorio';
    case 'isNotEmptyObject':
      return 'Este campo es obligatorio';
    case 'isInt':
      return 'Debe ser un número entero';
    case 'isBoolean':
      return 'Debe ser verdadero o falso';
    case 'isDate':
      return 'Debe ser una fecha válida';
    case 'isEnum':
      return 'El valor no es válido';
    case 'isIn':
      return 'El valor no es válido';
    case 'isISO8601':
      return 'Debe ser una fecha válida';
    case 'isUUID':
      return 'Debe ser un identificador válido';
    case 'minLength':
      return `Debe tener al menos ${num ?? '?'} caracteres`;
    case 'maxLength':
      return `Debe tener máximo ${num ?? '?'} caracteres`;
    case 'min':
      return `El valor mínimo es ${num ?? '?'}`;
    case 'max':
      return `El valor máximo es ${num ?? '?'}`;
    case 'matches':
      return defaultMessage.includes('must match') &&
        defaultMessage.includes('regular expression')
        ? 'El formato no es válido'
        : defaultMessage;
    case 'isArray':
      return 'Debe ser una lista';
    case 'arrayMinSize':
      return `Debe contener al menos ${num ?? '?'} elementos`;
    case 'arrayMaxSize':
      return `Debe contener máximo ${num ?? '?'} elementos`;
    default:
      return defaultMessage;
  }
}

function mapConstraintCode(constraint: string): string {
  switch (constraint) {
    case 'isEmail':
      return 'INVALID_FORMAT';
    case 'isNotEmpty':
      return 'REQUIRED';
    case 'isNotEmptyObject':
      return 'REQUIRED';
    case 'minLength':
      return 'MIN_LENGTH';
    case 'maxLength':
      return 'MAX_LENGTH';
    case 'min':
      return 'MIN_VALUE';
    case 'max':
      return 'MAX_VALUE';
    case 'isString':
      return 'INVALID_TYPE';
    case 'isNumber':
      return 'INVALID_TYPE';
    case 'isInt':
      return 'INVALID_TYPE';
    case 'isBoolean':
      return 'INVALID_TYPE';
    case 'isDate':
      return 'INVALID_FORMAT';
    case 'isEnum':
      return 'INVALID_VALUE';
    case 'isIn':
      return 'INVALID_VALUE';
    case 'isISO8601':
      return 'INVALID_FORMAT';
    case 'isUUID':
      return 'INVALID_FORMAT';
    case 'matches':
      return 'INVALID_FORMAT';
    case 'isArray':
      return 'INVALID_TYPE';
    case 'arrayMinSize':
      return 'MIN_SIZE';
    case 'arrayMaxSize':
      return 'MAX_SIZE';
    default:
      return 'INVALID_VALUE';
  }
}

function flattenErrors(
  errors: ValidationError[],
  parentPath = '',
): FieldError[] {
  const result: FieldError[] = [];

  for (const error of errors) {
    const path = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;

    if (error.constraints) {
      for (const [constraint, defaultMessage] of Object.entries(
        error.constraints,
      )) {
        result.push({
          field: path,
          message: getSpanishMessage(constraint, defaultMessage),
          code: mapConstraintCode(constraint),
        });
      }
    }

    if (error.children && error.children.length > 0) {
      result.push(...flattenErrors(error.children, path));
    }
  }

  return result;
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => {
      const fields = flattenErrors(errors);
      return new ValidationException('Error de validación', fields);
    },
  });
}
