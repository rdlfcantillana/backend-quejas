import { HttpException, HttpStatus } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { AppException } from '../exceptions/app.exception';
import { ErrorCode } from '../exceptions/error-codes';
import { IP_RATE_LIMIT_MESSAGE } from '../security/rate-limit';

function httpHost() {
  const response = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => ({ requestId: 'req-test' }),
    }),
  } as unknown as Parameters<AllExceptionsFilter['catch']>[1];
  return { response, host };
}

function prismaError(name: string, code: string, message: string) {
  return Object.assign(new Error(message), { name, code });
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    jest.restoreAllMocks();
  });

  it('devuelve envelope con code y details para AppException', () => {
    const { response, host } = httpHost();

    filter.catch(
      new AppException(
        'Este agente tiene quejas abiertas asignadas. Reasígnalas antes de continuar.',
        HttpStatus.CONFLICT,
        {
          code: ErrorCode.USER_HAS_OPEN_COMPLAINTS,
          details: { count: 2 },
        },
      ),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    const body = response.json.mock.calls[0][0];
    expect(body).toMatchObject({
      success: false,
      message:
        'Este agente tiene quejas abiertas asignadas. Reasígnalas antes de continuar.',
      error: {
        code: 'USER_HAS_OPEN_COMPLAINTS',
        requestId: 'req-test',
        details: { count: 2 },
      },
    });
    expect(typeof body.error.timestamp).toBe('string');
  });

  it('mapea P2002 a DATABASE_DUPLICATE sin filtrar el mensaje de Prisma', () => {
    const { response, host } = httpHost();

    filter.catch(
      prismaError(
        'PrismaClientKnownRequestError',
        'P2002',
        'Unique constraint failed on the fields: (`email`)',
      ),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    const body = response.json.mock.calls[0][0];
    expect(body.message).toBe('Ya existe un registro con esos datos');
    expect(body.error.code).toBe('DATABASE_DUPLICATE');
    expect(JSON.stringify(body)).not.toContain('Unique constraint');
    expect(JSON.stringify(body)).not.toContain('email');
  });

  it('mapea 429 del throttler a RATE_LIMITED con mensaje de IP', () => {
    const { response, host } = httpHost();

    filter.catch(new ThrottlerException(), host);

    expect(response.status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    const body = response.json.mock.calls[0][0];
    expect(body.message).toBe(IP_RATE_LIMIT_MESSAGE);
    expect(body.error.code).toBe('RATE_LIMITED');
  });

  it('oculta el mensaje interno en producción', () => {
    process.env.NODE_ENV = 'production';
    const { response, host } = httpHost();

    filter.catch(new Error('secret SQL'), host);

    expect(response.status).toHaveBeenCalledWith(
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
    const body = response.json.mock.calls[0][0];
    expect(body.message).toBe('Error interno del servidor');
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(body)).not.toContain('secret SQL');
  });

  it('un 409 de negocio usa CONFLICT', () => {
    const { response, host } = httpHost();

    filter.catch(
      new HttpException('Regla de negocio', HttpStatus.CONFLICT),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(response.json.mock.calls[0][0].error.code).toBe('CONFLICT');
  });
});
