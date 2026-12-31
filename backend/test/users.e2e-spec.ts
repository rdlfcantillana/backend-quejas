import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './test-app';
import { PrismaService } from '../src/config/prisma.service';

const TEST_PREFIX = 'e2e.usuarios.';
const TEST_EMAILS = [
  `${TEST_PREFIX}empleado@quejas.local`,
  `${TEST_PREFIX}borrado@quejas.local`,
];
const TEST_CIS = ['99110001', '99110002'];

describe('Users (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let adminId: string;

  const server = () => app.getHttpServer();

  async function cleanupTestUsers() {
    await prisma.user.deleteMany({
      where: {
        OR: [{ email: { in: TEST_EMAILS } }, { ci: { in: TEST_CIS } }],
      },
    });
  }

  async function login(email: string, password: string): Promise<string> {
    const res = await request(server())
      .post('/api/v1/auth/login')
      .send({ identifier: email, password, client: 'admin' })
      .expect(200);
    return res.body.data.accessToken as string;
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await cleanupTestUsers();
    const admin = await prisma.user.findUnique({
      where: { email: 'admin@quejas.local' },
    });
    adminId = admin!.id;
    adminToken = await login('admin@quejas.local', 'Admin12345!');
  });

  afterAll(async () => {
    await cleanupTestUsers();
    await app.close();
  });

  it('ADMIN lista usuarios paginados sin passwordHash', async () => {
    const res = await request(server())
      .get('/api/v1/users?page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body).toMatchObject({
      success: true,
      data: expect.any(Array),
      meta: {
        page: 1,
        limit: 10,
        total: expect.any(Number),
        totalPages: expect.any(Number),
      },
    });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(
      (res.body.data as Array<{ email: string }>).some(
        (user) => user.email === 'admin@quejas.local',
      ),
    ).toBe(true);
  });

  it('ADMIN crea empleado y el empleado debe cambiar contraseña antes de usar la API (403 PASSWORD_CHANGE_REQUIRED)', async () => {
    const created = await request(server())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Empleado',
        lastname: 'E2E',
        ci: TEST_CIS[0],
        email: TEST_EMAILS[0],
        password: 'Empleado123!',
        role: 'SUPPORT',
      })
      .expect(201);

    expect(created.body).toMatchObject({
      success: true,
      data: {
        id: expect.any(String),
        name: 'Empleado',
        lastname: 'E2E',
        ci: TEST_CIS[0],
        email: TEST_EMAILS[0],
        role: 'SUPPORT',
        isActive: true,
        mustChangePassword: true,
      },
    });
    expect(JSON.stringify(created.body)).not.toContain('passwordHash');

    const employeeToken = await login(TEST_EMAILS[0], 'Empleado123!');

    const blocked = await request(server())
      .get('/api/v1/users/se/workload')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(403);

    expect(blocked.body).toMatchObject({
      success: false,
      message: 'Debes cambiar tu contraseña antes de continuar',
      error: { code: 'PASSWORD_CHANGE_REQUIRED' },
    });
  });

  it('SUPPORT no puede acceder a /users (403)', async () => {
    const supportToken = await login('soporte@quejas.local', 'Soporte12345!');

    const res = await request(server())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(403);

    expect(res.body).toMatchObject({
      success: false,
      message: 'No tienes permiso para acceder a este recurso',
      error: { code: 'FORBIDDEN' },
    });
  });

  it('no permite rol desconocido ni password débil (400 con fields)', async () => {
    const res = await request(server())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Invalido',
        lastname: 'E2E',
        ci: '99110009',
        email: 'e2e.usuarios.invalido@quejas.local',
        password: 'debil',
        role: 'SUPERADMIN',
      })
      .expect(400);

    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR', fields: expect.any(Array) },
    });
    const fields = res.body.error.fields as Array<{ field: string }>;
    expect(fields.some((item) => item.field === 'role')).toBe(true);
    expect(fields.some((item) => item.field === 'password')).toBe(true);
  });

  it('DELETE /users/:id y POST /users/:id/restore funcionan para ADMIN', async () => {
    const created = await request(server())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Borrado',
        lastname: 'E2E',
        ci: TEST_CIS[1],
        email: TEST_EMAILS[1],
        password: 'Borrado123!',
        role: 'SE',
      })
      .expect(201);
    const userId = created.body.data.id as string;

    const deleted = await request(server())
      .delete(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(deleted.body).toMatchObject({
      success: true,
      message: 'Usuario eliminado correctamente',
    });

    const storedDeleted = await prisma.user.findUnique({
      where: { id: userId },
    });
    expect(storedDeleted?.deletedAt).not.toBeNull();
    expect(storedDeleted?.isActive).toBe(false);

    const deletedList = await request(server())
      .get('/api/v1/users?deleted=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (deletedList.body.data as Array<{ id: string }>).some(
        (user) => user.id === userId,
      ),
    ).toBe(true);

    const restored = await request(server())
      .post(`/api/v1/users/${userId}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    expect(restored.body).toMatchObject({
      success: true,
      data: {
        id: userId,
        deletedAt: null,
        isActive: true,
        lockedUntil: null,
      },
    });
  });

  it('admin no puede cambiarse el rol a sí mismo (403)', async () => {
    const res = await request(server())
      .patch(`/api/v1/users/${adminId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'SUPPORT' })
      .expect(403);

    expect(res.body).toMatchObject({
      success: false,
      message: 'No puedes cambiar tu propio rol',
      error: { code: 'FORBIDDEN' },
    });
  });
});
