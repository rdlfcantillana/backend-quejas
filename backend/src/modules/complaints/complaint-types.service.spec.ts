import { ComplaintTypesService } from './complaint-types.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';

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

describe('ComplaintTypesService', () => {
  const prisma = {
    complaintType: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    complaint: {
      count: jest.fn(),
    },
  } as any;

  const realtime = {
    emitToStaff: jest.fn(),
    emitToUser: jest.fn(),
    emitToUsers: jest.fn(),
  } as any;

  let service: ComplaintTypesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ComplaintTypesService(prisma, realtime);
  });

  it('list devuelve solo activos para no ADMIN aunque includeInactive sea true', async () => {
    prisma.complaintType.findMany.mockResolvedValue([
      { id: 't1', name: 'Agua', active: true },
    ]);

    const result = await service.list('CIUDADANO', true);

    expect(prisma.complaintType.findMany).toHaveBeenCalledWith({
      where: { active: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, active: true },
    });
    expect(result).toEqual([{ id: 't1', name: 'Agua', active: true }]);
  });

  it('list para ADMIN con includeInactive=true devuelve también inactivos', async () => {
    prisma.complaintType.findMany.mockResolvedValue([
      { id: 't1', name: 'Agua', active: true },
      { id: 't2', name: 'Ruidos', active: false },
    ]);

    const result = await service.list('ADMIN', true);

    expect(prisma.complaintType.findMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { name: 'asc' },
      select: { id: true, name: true, active: true },
    });
    expect(result).toHaveLength(2);
    expect(result[1]).toEqual({ id: 't2', name: 'Ruidos', active: false });
  });

  it('create con nombre duplicado responde 409 Ya existe un tipo de queja con ese nombre', async () => {
    prisma.complaintType.findUnique.mockResolvedValue({
      id: 't1',
      name: 'Ruidos',
      active: true,
    });

    await expectAppError(
      service.create({ name: '  Ruidos  ' }),
      409,
      ErrorCode.CONFLICT,
      'Ya existe un tipo de queja con ese nombre',
    );
    expect(prisma.complaintType.findUnique).toHaveBeenCalledWith({
      where: { name: 'Ruidos' },
    });
    expect(prisma.complaintType.create).not.toHaveBeenCalled();
  });

  it('create exitoso emite complaint-type.changed action created al staff', async () => {
    prisma.complaintType.findUnique.mockResolvedValue(null);
    prisma.complaintType.create.mockResolvedValue({
      id: 't3',
      name: 'Baches',
      active: true,
    });

    const result = await service.create({ name: '  Baches  ' });

    expect(result).toEqual({ id: 't3', name: 'Baches', active: true });
    expect(realtime.emitToStaff).toHaveBeenCalledWith(
      'complaint-type.changed',
      { typeId: 't3', action: 'created' },
    );
  });

  it('update y remove exitosos emiten complaint-type.changed con la acción correcta', async () => {
    prisma.complaintType.findUnique.mockResolvedValue({
      id: 't1',
      name: 'Agua',
      active: true,
    });
    prisma.complaintType.update.mockResolvedValue({
      id: 't1',
      name: 'Agua potable',
      active: true,
    });
    prisma.complaintType.delete.mockResolvedValue({ id: 't1' });

    await service.update('t1', { name: 'Agua potable' });
    expect(realtime.emitToStaff).toHaveBeenLastCalledWith(
      'complaint-type.changed',
      { typeId: 't1', action: 'updated' },
    );

    prisma.complaint.count.mockResolvedValue(0);
    await service.remove('t1');
    expect(realtime.emitToStaff).toHaveBeenLastCalledWith(
      'complaint-type.changed',
      { typeId: 't1', action: 'deleted' },
    );
  });

  it('remove con quejas asociadas responde 409 El tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.', async () => {
    prisma.complaintType.findUnique.mockResolvedValue({
      id: 't1',
      name: 'Ruidos',
      active: true,
    });
    prisma.complaint.count.mockResolvedValue(2);

    await expectAppError(
      service.remove('t1'),
      409,
      ErrorCode.CONFLICT,
      'El tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.',
    );
    expect(prisma.complaint.count).toHaveBeenCalledWith({
      where: { typeId: 't1' },
    });
    expect(prisma.complaintType.delete).not.toHaveBeenCalled();
  });

  it('update y remove inexistente responden 404 Tipo de queja no encontrado', async () => {
    prisma.complaintType.findUnique.mockResolvedValue(null);

    await expectAppError(
      service.update('no-existe', { active: false }),
      404,
      ErrorCode.NOT_FOUND,
      'Tipo de queja no encontrado',
    );
    await expectAppError(
      service.remove('no-existe'),
      404,
      ErrorCode.NOT_FOUND,
      'Tipo de queja no encontrado',
    );
  });
});
