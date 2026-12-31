import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { createTestApp } from './test-app';
import { PrismaService } from '../src/config/prisma.service';
import type { Role } from '../generated/client';

const MESSAGE_PREFIX = 'e2e.notificacion.';
const SUFFIX = `${Date.now()}`;

describe('Notifications (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ciudadanoToken: string;
  let ciudadanoId: string;
  let adminId: string;

  const server = () => app.getHttpServer();

  async function login(
    identifier: string,
    password: string,
    client: 'admin' | 'app',
  ): Promise<string> {
    const res = await request(server())
      .post('/api/v1/auth/login')
      .send({ identifier, password, client })
      .expect(200);
    return res.body.data.accessToken as string;
  }

  async function resetDemoAccounts() {
    const accounts: Array<{
      email: string;
      password: string;
      role: Role;
    }> = [
      {
        email: 'admin@quejas.local',
        password: 'Admin12345!',
        role: 'ADMIN',
      },
      {
        email: 'ciudadano@quejas.local',
        password: 'Ciudadano12345!',
        role: 'CIUDADANO',
      },
    ];
    for (const account of accounts) {
      await prisma.user.updateMany({
        where: { email: account.email },
        data: {
          role: account.role,
          passwordHash: await bcrypt.hash(account.password, 12),
          failedLoginAttempts: 0,
          lockedUntil: null,
          mustChangePassword: false,
          isActive: true,
          deletedAt: null,
        },
      });
    }
  }

  async function cleanupNotifications() {
    await prisma.notification.deleteMany({
      where: { message: { startsWith: MESSAGE_PREFIX } },
    });
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDemoAccounts();
    await cleanupNotifications();

    const ciudadano = await prisma.user.findUniqueOrThrow({
      where: { email: 'ciudadano@quejas.local' },
    });
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@quejas.local' },
    });
    ciudadanoId = ciudadano.id;
    adminId = admin.id;

    ciudadanoToken = await login(
      'ciudadano@quejas.local',
      'Ciudadano12345!',
      'app',
    );
  });

  afterAll(async () => {
    await cleanupNotifications();
    await app.close();
  });

  it('GET /notifications devuelve solo las mías con meta', async () => {
    const mine = await prisma.notification.create({
      data: {
        userId: ciudadanoId,
        message: `${MESSAGE_PREFIX}mia.${SUFFIX}`,
      },
    });
    const other = await prisma.notification.create({
      data: {
        userId: adminId,
        message: `${MESSAGE_PREFIX}ajena.${SUFFIX}`,
      },
    });

    const res = await request(server())
      .get('/api/v1/notifications?page=1&limit=100')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);

    expect(res.body).toMatchObject({
      success: true,
      meta: {
        page: 1,
        limit: 100,
        total: expect.any(Number),
        totalPages: expect.any(Number),
      },
    });
    const messages = (res.body.data as Array<{ message: string }>).map(
      (item) => item.message,
    );
    expect(messages).toContain(mine.message);
    expect(messages).not.toContain(other.message);
    const item = (res.body.data as Array<Record<string, unknown>>).find(
      (notification) => notification.id === mine.id,
    );
    expect(item).toEqual({
      id: mine.id,
      message: mine.message,
      read: false,
      complaintId: null,
      createdAt: mine.createdAt.toISOString(),
    });
  });

  it('PATCH /notifications/:id/read de otro usuario devuelve 404', async () => {
    const other = await prisma.notification.create({
      data: {
        userId: adminId,
        message: `${MESSAGE_PREFIX}no-leer.${SUFFIX}`,
      },
    });

    const res = await request(server())
      .patch(`/api/v1/notifications/${other.id}/read`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(404);

    expect(res.body).toMatchObject({
      success: false,
      message: 'Notificación no encontrada',
      error: { code: 'NOT_FOUND' },
    });
    const persisted = await prisma.notification.findUniqueOrThrow({
      where: { id: other.id },
    });
    expect(persisted.read).toBe(false);

    const own = await prisma.notification.create({
      data: {
        userId: ciudadanoId,
        message: `${MESSAGE_PREFIX}propia.${SUFFIX}`,
      },
    });
    const marked = await request(server())
      .patch(`/api/v1/notifications/${own.id}/read`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(marked.body).toMatchObject({
      success: true,
      data: {
        id: own.id,
        message: own.message,
        read: true,
        complaintId: null,
      },
    });
  });

  it('PATCH /notifications/read-all devuelve updated', async () => {
    const first = await prisma.notification.create({
      data: {
        userId: ciudadanoId,
        message: `${MESSAGE_PREFIX}leer-todas-1.${SUFFIX}`,
      },
    });
    const second = await prisma.notification.create({
      data: {
        userId: ciudadanoId,
        message: `${MESSAGE_PREFIX}leer-todas-2.${SUFFIX}`,
      },
    });
    await prisma.notification.create({
      data: {
        userId: adminId,
        message: `${MESSAGE_PREFIX}admin-sin-leer.${SUFFIX}`,
      },
    });

    const res = await request(server())
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);

    expect(res.body).toMatchObject({
      success: true,
      data: { updated: expect.any(Number) },
    });
    expect(res.body.data.updated).toBeGreaterThanOrEqual(2);

    const rows = await prisma.notification.findMany({
      where: { id: { in: [first.id, second.id] } },
    });
    expect(rows.every((row) => row.read)).toBe(true);
    const adminUnread = await prisma.notification.count({
      where: {
        userId: adminId,
        message: { startsWith: `${MESSAGE_PREFIX}admin-sin-leer.` },
        read: false,
      },
    });
    expect(adminUnread).toBe(1);
  });
});
