import { requireJwtSecret } from './env.util';

describe('requireJwtSecret', () => {
  const originalSecret = process.env.JWT_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  it('lanza si JWT_SECRET falta, es corto o es el literal prohibido', () => {
    delete process.env.JWT_SECRET;
    expect(() => requireJwtSecret()).toThrow();

    process.env.JWT_SECRET = 'corto';
    expect(() => requireJwtSecret()).toThrow();

    process.env.JWT_SECRET = 'change-this-in-production';
    expect(() => requireJwtSecret()).toThrow();
  });

  it('devuelve el secreto cuando es seguro', () => {
    process.env.JWT_SECRET = '0123456789abcdef0123456789abcdef';

    expect(requireJwtSecret()).toBe('0123456789abcdef0123456789abcdef');
  });
});
