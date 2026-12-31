import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { createTestApp } from './test-app';
import { PrismaService } from '../src/config/prisma.service';

const E2E_EMAIL = 'e2e.usuario@quejas.local';
const E2E_CI = '87654321';

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const server = () => app.getHttpServer();

  async function resetDemoAccounts() {
    const accounts = [
      { email: 'ciudadano@quejas.local', password: 'Ciudadano12345!' },
      { email: 'soporte@quejas.local', password: 'Soporte12345!' },
    ];
    for (const account of accounts) {
      await prisma.user.updateMany({
        where: { email: account.email },
        data: {
          passwordHash: await bcrypt.hash(account.password, 12),
          failedLoginAttempts: 0,
          lockedUntil: null,
          mustChangePassword: false,
        },
      });
    }
  }

  async function removeE2eUser() {
    await prisma.user.deleteMany({
      where: { OR: [{ email: E2E_EMAIL }, { ci: E2E_CI }] },
    });
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDemoAccounts();
    await removeE2eUser();
  });

  afterAll(async () => {
    await resetDemoAccounts();
    await removeE2eUser();
    await app.close();
  });

  it('POST /api/v1/auth/login ciudadano con client app devuelve 200 y envelope', async () => {
    const res = await request(server())
      .post('/api/v1/auth/login')
      .send({
        identifier: 'ciudadano@quejas.local',
        password: 'Ciudadano12345!',
        client: 'app',
      })
      .expect(200);

    expect(res.body).toMatchObject({
      success: true,
      data: {
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        user: {
          id: expect.any(String),
          email: 'ciudadano@quejas.local',
          role: 'CIUDADANO',
          mustChangePassword: false,
        },
      },
    });
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('token ausente, expirado o basura y cookie malformada responden 401 con envelope INVALID_CREDENTIALS', async () => {
    const missing = await request(server()).get('/api/v1/auth/me').expect(401);
    expect(missing.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_CREDENTIALS' },
    });

    const garbage = await request(server())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer basura')
      .expect(401);
    expect(garbage.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_CREDENTIALS' },
    });

    const ciudadano = await prisma.user.findUnique({
      where: { email: 'ciudadano@quejas.local' },
    });
    const expiredToken = app
      .get(JwtService)
      .sign(
        { sub: ciudadano!.id, role: ciudadano!.role },
        { expiresIn: '-1s' },
      );
    const expired = await request(server())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);
    expect(expired.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_CREDENTIALS' },
    });

    const malformedCookie = await request(server())
      .get('/api/v1/auth/me')
      .set('Cookie', 'ql_rt=%E0%A4%A')
      .expect(401);
    expect(malformedCookie.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_CREDENTIALS' },
    });
  });

  it('login admin con client admin para ciudadano devuelve 403 "Solo personal autorizado"', async () => {
    const res = await request(server())
      .post('/api/v1/auth/login')
      .send({
        identifier: 'ciudadano@quejas.local',
        password: 'Ciudadano12345!',
        client: 'admin',
      })
      .expect(403);

    expect(res.body).toMatchObject({
      success: false,
      message: 'Solo personal autorizado',
      error: { code: 'FORBIDDEN' },
    });
  });

  it('PATCH /auth/change-password obligatorio: ruta protegida devuelve 403 PASSWORD_CHANGE_REQUIRED y GET /auth/me funciona', async () => {
    await prisma.user.update({
      where: { email: 'soporte@quejas.local' },
      data: {
        mustChangePassword: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    try {
      const login = await request(server())
        .post('/api/v1/auth/login')
        .send({
          identifier: 'soporte@quejas.local',
          password: 'Soporte12345!',
          client: 'admin',
        })
        .expect(200);

      expect(login.body.data.user.mustChangePassword).toBe(true);
      const accessToken = login.body.data.accessToken as string;

      const blocked = await request(server())
        .patch('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'No debería actualizarse' })
        .expect(403);

      expect(blocked.body).toMatchObject({
        success: false,
        message: 'Debes cambiar tu contraseña antes de continuar',
        error: { code: 'PASSWORD_CHANGE_REQUIRED' },
      });

      const me = await request(server())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(me.body).toMatchObject({
        success: true,
        data: {
          email: 'soporte@quejas.local',
          role: 'SUPPORT',
          mustChangePassword: true,
        },
      });
    } finally {
      await prisma.user.update({
        where: { email: 'soporte@quejas.local' },
        data: { mustChangePassword: false },
      });
    }
  });

  it('refresh rota y el token anterior devuelve 401', async () => {
    const login = await request(server())
      .post('/api/v1/auth/login')
      .send({
        identifier: 'ciudadano@quejas.local',
        password: 'Ciudadano12345!',
        client: 'app',
      })
      .expect(200);

    const oldToken = login.body.data.refreshToken as string;

    const rotated = await request(server())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldToken })
      .expect(200);

    expect(rotated.body).toMatchObject({
      success: true,
      data: {
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        user: { email: 'ciudadano@quejas.local' },
      },
    });
    expect(rotated.body.data.refreshToken).not.toBe(oldToken);

    const reused = await request(server())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldToken })
      .expect(401);

    expect(reused.body).toMatchObject({
      success: false,
      error: { code: 'REFRESH_INVALID' },
    });
  });

  it('dos refresh concurrentes con el mismo token: solo uno gana y el otro recibe 401 REFRESH_INVALID', async () => {
    const login = await request(server())
      .post('/api/v1/auth/login')
      .send({
        identifier: 'ciudadano@quejas.local',
        password: 'Ciudadano12345!',
        client: 'app',
      })
      .expect(200);

    const refreshToken = login.body.data.refreshToken as string;

    const [first, second] = await Promise.all([
      request(server()).post('/api/v1/auth/refresh').send({ refreshToken }),
      request(server()).post('/api/v1/auth/refresh').send({ refreshToken }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 401]);
    const loser = first.status === 401 ? first : second;
    expect(loser.body).toMatchObject({
      success: false,
      error: { code: 'REFRESH_INVALID' },
    });
  });

  it('register + login + mi perfil', async () => {
    const register = await request(server())
      .post('/api/v1/auth/register')
      .send({
        name: 'E2E',
        lastname: 'Prueba',
        ci: E2E_CI,
        email: 'E2E.Usuario@Quejas.Local',
        password: 'E2eUsuario123!',
      })
      .expect(201);

    expect(register.body).toMatchObject({
      success: true,
      message: 'Cuenta creada correctamente',
      data: {
        user: {
          email: E2E_EMAIL,
          ci: E2E_CI,
          role: 'CIUDADANO',
          mustChangePassword: false,
        },
      },
    });
    expect(JSON.stringify(register.body)).not.toContain('passwordHash');

    const login = await request(server())
      .post('/api/v1/auth/login')
      .send({
        identifier: E2E_EMAIL,
        password: 'E2eUsuario123!',
        client: 'app',
      })
      .expect(200);

    const accessToken = login.body.data.accessToken as string;

    const me = await request(server())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(me.body).toMatchObject({
      success: true,
      data: {
        email: E2E_EMAIL,
        ci: E2E_CI,
        name: 'E2E',
        lastname: 'Prueba',
        role: 'CIUDADANO',
      },
    });
    expect(JSON.stringify(me.body)).not.toContain('passwordHash');

    const updated = await request(server())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'E2E Actualizado' })
      .expect(200);

    expect(updated.body.data.name).toBe('E2E Actualizado');
  });
});
