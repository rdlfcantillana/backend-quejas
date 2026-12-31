import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PaginationDto, paginatedMeta } from './pagination.dto';

describe('PaginationDto', () => {
  it('usa page=1 y limit=20 por defecto', () => {
    const dto = plainToInstance(PaginationDto, {});

    expect(dto.page).toBe(1);
    expect(dto.limit).toBe(20);
    expect(dto.order).toBe('desc');
  });

  it('rechaza page=0 y limit=101 con errores de validación', async () => {
    const dto = plainToInstance(PaginationDto, { page: 0, limit: 101 });

    const errors = await validate(dto);
    const properties = errors.map((error) => error.property);

    expect(properties).toEqual(expect.arrayContaining(['page', 'limit']));
  });

  it('calcula totalPages redondeando hacia arriba', () => {
    expect(paginatedMeta(1, 20, 45)).toEqual({
      page: 1,
      limit: 20,
      total: 45,
      totalPages: 3,
    });
  });
});
