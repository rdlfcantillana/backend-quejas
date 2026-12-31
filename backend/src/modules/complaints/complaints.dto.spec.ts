import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateComplaintDto, ListComplaintsQueryDto } from './complaints.dto';

describe('complaints DTOs', () => {
  it('CreateComplaintDto rechaza description de 9 caracteres, typeId no UUID y lat fuera de rango', async () => {
    const dto = plainToInstance(CreateComplaintDto, {
      description: '123456789',
      typeId: 'no-es-uuid',
      locationLat: 91,
    });

    const errors = await validate(dto);
    const properties = errors.map((error) => error.property);

    expect(properties).toEqual(
      expect.arrayContaining(['description', 'typeId', 'locationLat']),
    );
  });

  it('CreateComplaintDto acepta description de 2000 caracteres con emoji y acentos', async () => {
    const description = `${'a'.repeat(1995)}á😀😀`;
    expect(description.length).toBe(2000);

    const dto = plainToInstance(CreateComplaintDto, {
      description,
      typeId: '11111111-1111-4111-8111-111111111111',
      locationLat: 10.5,
      locationLon: -66.9,
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('ListComplaintsQueryDto rechaza page=0, limit=101, from inválido, status desconocido y sort desconocido', async () => {
    const dto = plainToInstance(ListComplaintsQueryDto, {
      page: 0,
      limit: 101,
      from: 'no-es-fecha',
      status: 'OTRO',
      sort: 'desconocido',
    });

    const errors = await validate(dto);
    const properties = errors.map((error) => error.property);

    expect(properties).toEqual(
      expect.arrayContaining(['page', 'limit', 'from', 'status', 'sort']),
    );
  });
});
