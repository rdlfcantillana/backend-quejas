import { SettingsService, DEFAULT_ORG_NAME } from './settings.service';

describe('SettingsService', () => {
  const prisma = {
    setting: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
  } as any;
  const audit = { log: jest.fn() } as any;
  let service: SettingsService;

  beforeEach(() => {
    jest.clearAllMocks();
    audit.log.mockResolvedValue(undefined);
    prisma.setting.upsert.mockResolvedValue({});
    service = new SettingsService(prisma, audit);
  });

  it('getSettings devuelve defaults cuando no hay filas', async () => {
    prisma.setting.findMany.mockResolvedValue([]);
    const result = await service.getSettings();
    expect(result).toEqual({
      orgName: DEFAULT_ORG_NAME,
      supportEmail: '',
    });
    expect(prisma.setting.findMany).toHaveBeenCalledWith({
      where: { key: { in: ['org.name', 'org.supportEmail'] } },
      select: { key: true, value: true },
    });
  });

  it('getSettings lee org.name y org.supportEmail de BD y usa default si org.name vacío', async () => {
    prisma.setting.findMany.mockResolvedValue([
      { key: 'org.name', value: '  Municipalidad de Prueba  ' },
      { key: 'org.supportEmail', value: 'soporte@prueba.gob' },
    ]);
    await expect(service.getSettings()).resolves.toEqual({
      orgName: 'Municipalidad de Prueba',
      supportEmail: 'soporte@prueba.gob',
    });
  });

  it('getOrgName devuelve el org.name configurado o vacío si no existe', async () => {
    prisma.setting.findUnique.mockResolvedValueOnce({ value: ' Alcaldía ' });
    await expect(service.getOrgName()).resolves.toBe('Alcaldía');
    expect(prisma.setting.findUnique).toHaveBeenCalledWith({
      where: { key: 'org.name' },
      select: { value: true },
    });

    prisma.setting.findUnique.mockResolvedValueOnce(null);
    await expect(service.getOrgName()).resolves.toBe('');

    prisma.setting.findUnique.mockResolvedValueOnce({ value: '   ' });
    await expect(service.getOrgName()).resolves.toBe('');
  });

  it('update hace upsert de claves enviadas, audita settings.update y devuelve settings', async () => {
    prisma.setting.findMany.mockResolvedValue([
      { key: 'org.name', value: 'Nueva Entidad' },
      { key: 'org.supportEmail', value: 'ayuda@entidad.gob' },
    ]);

    const result = await service.update(
      { orgName: 'Nueva Entidad', supportEmail: 'ayuda@entidad.gob' },
      'adm1',
    );

    expect(prisma.setting.upsert).toHaveBeenCalledWith({
      where: { key: 'org.name' },
      update: { value: 'Nueva Entidad' },
      create: { key: 'org.name', value: 'Nueva Entidad' },
    });
    expect(prisma.setting.upsert).toHaveBeenCalledWith({
      where: { key: 'org.supportEmail' },
      update: { value: 'ayuda@entidad.gob' },
      create: { key: 'org.supportEmail', value: 'ayuda@entidad.gob' },
    });
    expect(audit.log).toHaveBeenCalledWith({
      actorId: 'adm1',
      action: 'settings.update',
      entityType: 'Setting',
      entityId: 'org',
      details: {
        orgName: 'Nueva Entidad',
        supportEmail: 'ayuda@entidad.gob',
      },
    });
    expect(result).toEqual({
      orgName: 'Nueva Entidad',
      supportEmail: 'ayuda@entidad.gob',
    });
  });

  it('update parcial solo toca la clave enviada', async () => {
    prisma.setting.findMany.mockResolvedValue([
      { key: 'org.name', value: 'Solo Nombre' },
    ]);

    await service.update({ orgName: 'Solo Nombre' }, 'adm1');

    expect(prisma.setting.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.setting.upsert).toHaveBeenCalledWith({
      where: { key: 'org.name' },
      update: { value: 'Solo Nombre' },
      create: { key: 'org.name', value: 'Solo Nombre' },
    });
  });
});
