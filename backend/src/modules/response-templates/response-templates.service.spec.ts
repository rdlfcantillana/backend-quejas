import { HttpStatus } from '@nestjs/common';
import { ResponseTemplatesService } from './response-templates.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';

function templateRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'rt1',
    title: 'Saludo',
    body: 'Gracias por tu queja',
    active: true,
    ...overrides,
  };
}

async function expectAppError(
  promise: Promise<unknown>,
  status: number,
  code: ErrorCode,
  message: string,
) {
  let error: unknown;
  try {
    await promise;
  } catch (caught) {
    error = caught;
  }
  expect(error).toBeInstanceOf(AppException);
  const appError = error as AppException;
  expect(appError.getStatus()).toBe(status);
  expect(appError.code).toBe(code);
  expect(appError.message).toBe(message);
}

describe('ResponseTemplatesService', () => {
  const prisma = {
    responseTemplate: {
      findMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  } as any;
  let service: ResponseTemplatesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ResponseTemplatesService(prisma);
  });

  it('findAll devuelve solo activas ordenadas title asc por defecto', async () => {
    prisma.responseTemplate.findMany.mockResolvedValue([templateRow()]);

    const result = await service.findAll({}, 'SUPPORT');

    expect(prisma.responseTemplate.findMany).toHaveBeenCalledWith({
      where: { active: true },
      select: { id: true, title: true, body: true, active: true },
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
    });
    expect(result).toEqual([
      {
        id: 'rt1',
        title: 'Saludo',
        body: 'Gracias por tu queja',
        active: true,
      },
    ]);
  });

  it('findAll con includeInactive solo ADMIN ve todas; SUPPORT/SE ignoran el flag', async () => {
    prisma.responseTemplate.findMany.mockResolvedValue([]);

    await service.findAll({ includeInactive: true }, 'ADMIN');
    expect(prisma.responseTemplate.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: {} }),
    );

    for (const role of ['SUPPORT', 'SE']) {
      await service.findAll({ includeInactive: true }, role);
      expect(prisma.responseTemplate.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { active: true } }),
      );
    }
  });

  it('create guarda createdById y devuelve solo id/title/body/active', async () => {
    prisma.responseTemplate.create.mockResolvedValue(templateRow());

    const result = await service.create(
      { title: 'Saludo', body: 'Gracias por tu queja' },
      'adm1',
    );

    expect(prisma.responseTemplate.create).toHaveBeenCalledWith({
      data: {
        title: 'Saludo',
        body: 'Gracias por tu queja',
        active: true,
        createdById: 'adm1',
      },
      select: { id: true, title: true, body: true, active: true },
    });
    expect(result).toEqual({
      id: 'rt1',
      title: 'Saludo',
      body: 'Gracias por tu queja',
      active: true,
    });
    expect(Object.keys(result).sort()).toEqual([
      'active',
      'body',
      'id',
      'title',
    ]);
  });

  it('update inexistente responde 404 Plantilla no encontrada', async () => {
    prisma.responseTemplate.findUnique.mockResolvedValue(null);
    await expectAppError(
      service.update('no-existe', { active: false }),
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Plantilla no encontrada',
    );
    expect(prisma.responseTemplate.update).not.toHaveBeenCalled();
  });

  it('update aplica solo los campos enviados', async () => {
    prisma.responseTemplate.findUnique.mockResolvedValue({ id: 'rt1' });
    prisma.responseTemplate.update.mockResolvedValue(
      templateRow({ title: 'Nuevo', active: false }),
    );

    const result = await service.update('rt1', {
      title: 'Nuevo',
      active: false,
    });

    expect(prisma.responseTemplate.update).toHaveBeenCalledWith({
      where: { id: 'rt1' },
      data: { title: 'Nuevo', active: false },
      select: { id: true, title: true, body: true, active: true },
    });
    expect(result).toMatchObject({ title: 'Nuevo', active: false });
  });

  it('remove inexistente responde 404 y existente hace borrado real', async () => {
    prisma.responseTemplate.findUnique.mockResolvedValueOnce(null);
    await expectAppError(
      service.remove('no-existe'),
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Plantilla no encontrada',
    );
    expect(prisma.responseTemplate.delete).not.toHaveBeenCalled();

    prisma.responseTemplate.findUnique.mockResolvedValueOnce({ id: 'rt1' });
    prisma.responseTemplate.delete.mockResolvedValue({ id: 'rt1' });

    await service.remove('rt1');

    expect(prisma.responseTemplate.delete).toHaveBeenCalledWith({
      where: { id: 'rt1' },
    });
  });
});
