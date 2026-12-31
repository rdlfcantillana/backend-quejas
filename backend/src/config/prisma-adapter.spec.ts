import { createPrismaAdapter } from './prisma-adapter';

describe('createPrismaAdapter', () => {
  it('crea el adapter con una URL mysql valida', () => {
    expect(() =>
      createPrismaAdapter('mysql://root:dev@127.0.0.1:13308/quejas'),
    ).not.toThrow();
  });

  it('lanza error si no hay DATABASE_URL', () => {
    expect(() => createPrismaAdapter('')).toThrow(
      'DATABASE_URL no está definida',
    );
  });
});
