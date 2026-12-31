import {
  mapComplaintCreateInput,
  mapCoordinates,
  mapStatusName,
  normalizeCi,
  normalizeEmail,
  pickRole,
} from './migrate-mongo.mappers';

describe('migrate-mongo mappers', () => {
  it('pickRole prioriza admin > support > se > ciudadano y cae a CIUDADANO sin roles', () => {
    expect(pickRole(['ciudadano', 'se', 'support', 'admin'])).toBe('ADMIN');
    expect(pickRole(['ciudadano', 'se', 'support'])).toBe('SUPPORT');
    expect(pickRole(['ciudadano', 'se'])).toBe('SE');
    expect(pickRole(['ciudadano'])).toBe('CIUDADANO');
    expect(pickRole([])).toBe('CIUDADANO');
    expect(pickRole(['ADMIN', ' Support '])).toBe('ADMIN');
  });

  it('mapStatusName mapea pendiente, en proceso y realizado ignorando mayúsculas y espacios', () => {
    expect(mapStatusName('pendiente')).toBe('PENDIENTE');
    expect(mapStatusName('  EN PROCESO  ')).toBe('EN_PROCESO');
    expect(mapStatusName('Realizado')).toBe('REALIZADO');
  });

  it('mapStatusName desconocido cae a PENDIENTE', () => {
    expect(mapStatusName('cancelado')).toBe('PENDIENTE');
    expect(mapStatusName(undefined)).toBe('PENDIENTE');
  });

  it('normalizeCi convierte número a string sin puntos y recorta espacios', () => {
    expect(normalizeCi(12345678)).toBe('12345678');
    expect(normalizeCi('12.345.678 ')).toBe('12345678');
  });

  it('normalizeEmail recorta y pasa a minúsculas', () => {
    expect(normalizeEmail('  Usuario@Quejas.Local  ')).toBe(
      'usuario@quejas.local',
    );
  });

  it('mapCoordinates tolera documento sin coordenadas y valores nulos', () => {
    expect(mapCoordinates()).toEqual({
      locationLat: null,
      locationLon: null,
    });
    expect(mapCoordinates({ lat: null, lon: null })).toEqual({
      locationLat: null,
      locationLon: null,
    });
    expect(mapCoordinates({ lat: 10.5, lon: -66.9 })).toEqual({
      locationLat: 10.5,
      locationLon: -66.9,
    });
  });

  it('mapComplaintCreateInput conserva createdAt, mapea status y tipo y devuelve null si falta el creador o el tipo', () => {
    const createdAt = new Date('2025-01-02T03:04:05.000Z');
    const updatedAt = new Date('2025-02-03T04:05:06.000Z');
    const refs = {
      userIdByOldId: new Map<string, string>([
        ['u1', 'new-u1'],
        ['u2', 'new-u2'],
      ]),
      typeIdByOldId: new Map<string, string>([['t1', 'new-t1']]),
      statusNameByOldId: new Map<string, string>([['s1', 'En Proceso']]),
    };
    const doc = {
      _id: 'c1',
      description: 'Luminaria apagada',
      type_id: 't1',
      status_id: 's1',
      createdBy: 'u1',
      assignedTo: 'u2',
      location_coordinates: { lat: 10.5, lon: -66.9 },
      createdAt,
      updatedAt,
    };

    expect(mapComplaintCreateInput(doc, refs)).toEqual({
      description: 'Luminaria apagada',
      typeId: 'new-t1',
      status: 'EN_PROCESO',
      createdById: 'new-u1',
      assignedToId: 'new-u2',
      locationLat: 10.5,
      locationLon: -66.9,
      createdAt,
      updatedAt,
    });

    expect(
      mapComplaintCreateInput({ ...doc, createdBy: 'u-desconocido' }, refs),
    ).toBeNull();
    expect(
      mapComplaintCreateInput({ ...doc, type_id: 't-desconocido' }, refs),
    ).toBeNull();
  });
});
