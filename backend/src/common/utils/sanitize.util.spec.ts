import { sanitizeResponse } from './sanitize.util';

describe('sanitizeResponse', () => {
  it('elimina passwordHash, tokens y secretos en objetos anidados y arreglos', () => {
    const input = {
      id: 'u1',
      passwordHash: 'x',
      nested: { refreshToken: 't', tokenHash: 'h', resetToken: 'r', ok: 1 },
      list: [{ password: 'p', keep: true }],
    };

    expect(sanitizeResponse(input)).toEqual({
      id: 'u1',
      nested: { ok: 1 },
      list: [{ keep: true }],
    });
  });

  it('conserva fechas y valores primitivos', () => {
    const date = new Date('2026-01-01T00:00:00.000Z');

    const clean = sanitizeResponse({
      createdAt: date,
      total: 3,
      active: true,
      none: null,
      text: 'hola',
    });

    expect(clean.createdAt).toBeInstanceOf(Date);
    expect(clean.createdAt.toISOString()).toBe(date.toISOString());
    expect(clean.total).toBe(3);
    expect(clean.active).toBe(true);
    expect(clean.none).toBeNull();
    expect(clean.text).toBe('hola');
  });
});
