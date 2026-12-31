import { Test } from '@nestjs/testing';

describe('AppModule', () => {
  beforeAll(() => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ||
      'mysql://root:dev@127.0.0.1:13308/quejas_test';
  });

  it('compila el módulo raíz', async () => {
    const { AppModule } = await import('./app.module');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    expect(moduleRef).toBeDefined();
    await moduleRef.close();
  });
});
