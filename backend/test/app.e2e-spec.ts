import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './test-app';

describe('App (e2e)', () => {
  let app: INestApplication;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health responde 200 con status, database y timestamp', async () => {
    const res = await request(server()).get('/api/v1/health').expect(200);

    expect(res.body.data).toMatchObject({
      status: 'ok',
      database: 'connected',
      timestamp: expect.any(String),
    });
    expect(Number.isNaN(Date.parse(res.body.data.timestamp))).toBe(false);
  });

  it('respuesta exitosa lleva envelope success, message y data', async () => {
    const res = await request(server()).get('/api/v1/health').expect(200);

    expect(res.body).toMatchObject({
      success: true,
      message: expect.any(String),
      data: expect.any(Object),
    });
  });

  it('ruta inexistente responde 404 con envelope y code NOT_FOUND', async () => {
    const res = await request(server())
      .get('/api/v1/ruta-que-no-existe')
      .expect(404);

    expect(res.body).toMatchObject({
      success: false,
      message: expect.any(String),
      error: {
        code: 'NOT_FOUND',
        timestamp: expect.any(String),
      },
    });
  });

  it('ruta protegida sin token responde 401 con code INVALID_CREDENTIALS', async () => {
    const res = await request(server()).get('/api/v1/auth/me').expect(401);

    expect(res.body).toMatchObject({
      success: false,
      message: expect.any(String),
      error: { code: 'INVALID_CREDENTIALS' },
    });
  });

  it('ruta protegida con Bearer basura responde 401 con envelope', async () => {
    const res = await request(server())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-basura')
      .expect(401);

    expect(res.body).toMatchObject({
      success: false,
      message: expect.any(String),
      error: { code: 'INVALID_CREDENTIALS' },
    });
  });

  it('cookie malformada no rompe la petición (401 o 403 con envelope JSON)', async () => {
    const res = await request(server())
      .get('/api/v1/auth/me')
      .set('Cookie', 'ql_rt=%E0%A4%A; sesion=%ZZ');

    expect([401, 403]).toContain(res.status);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toMatchObject({
      success: false,
      message: expect.any(String),
      error: { code: expect.any(String) },
    });
  });

  it('respuesta /api/* lleva Cache-Control: no-store', async () => {
    const res = await request(server()).get('/api/v1/health').expect(200);

    expect(res.headers['cache-control']).toBe('no-store');
  });
});
