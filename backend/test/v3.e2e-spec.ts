import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { createTestApp } from './test-app';
import { PrismaService } from '../src/config/prisma.service';

const PREFIX = 'e2e.v3.';
const SUFFIX = `${Date.now()}`;
const V3_CITIZEN_EMAIL = 'v3.ciudadano@quejas.local';
const V3_CITIZEN_CI = 'V3E2E0001';

describe('v3 endpoints (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let supportToken: string;
  let seToken: string;
  let ciudadanoToken: string;
  let demoCiudadanoToken: string;
  let v3CiudadanoId: string;
  let seId: string;
  let typeId: string;
  let complaintId: string;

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
    const accounts: Array<{ email: string; password: string; role: string }> = [
      {
        email: 'admin@quejas.local',
        password: 'Admin12345!',
        role: 'ADMIN',
      },
      {
        email: 'soporte@quejas.local',
        password: 'Soporte12345!',
        role: 'SUPPORT',
      },
      { email: 'se@quejas.local', password: 'Agente12345!', role: 'SE' },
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
          role: account.role as 'ADMIN' | 'SUPPORT' | 'SE' | 'CIUDADANO',
          passwordHash: await bcrypt.hash(account.password, 12),
          failedLoginAttempts: 0,
          lockedUntil: null,
          mustChangePassword: false,
          isActive: true,
          deletedAt: null,
        },
      });
    }
    const v3Hash = await bcrypt.hash('Ciudadano12345!', 12);
    await prisma.user.upsert({
      where: { email: V3_CITIZEN_EMAIL },
      update: {
        role: 'CIUDADANO',
        passwordHash: v3Hash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        mustChangePassword: false,
        isActive: true,
        deletedAt: null,
        name: 'V3',
        lastname: 'Ciudadano',
        ci: V3_CITIZEN_CI,
      },
      create: {
        email: V3_CITIZEN_EMAIL,
        ci: V3_CITIZEN_CI,
        name: 'V3',
        lastname: 'Ciudadano',
        role: 'CIUDADANO',
        passwordHash: v3Hash,
      },
    });
  }

  async function cleanupV3Data() {
    const complaints = await prisma.complaint.findMany({
      where: { description: { startsWith: PREFIX } },
      select: { id: true },
    });
    const ids = complaints.map((complaint) => complaint.id);
    if (ids.length > 0) {
      await prisma.complaintMessage.deleteMany({
        where: { complaintId: { in: ids } },
      });
      await prisma.notification.deleteMany({
        where: { complaintId: { in: ids } },
      });
      await prisma.complaintResponse.deleteMany({
        where: { complaintId: { in: ids } },
      });
      await prisma.auditLog.deleteMany({
        where: { entityType: 'Complaint', entityId: { in: ids } },
      });
      await prisma.complaint.deleteMany({ where: { id: { in: ids } } });
    }
  }

  async function createComplaint(label: string): Promise<string> {
    const res = await request(server())
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({
        description: `${PREFIX}${label}.${SUFFIX}, "comillas"`,
        typeId,
      })
      .expect(201);
    return res.body.data.id as string;
  }

  async function notificationsFor(
    token: string,
    targetComplaintId: string,
  ): Promise<Array<{ message: string; complaintId: string | null }>> {
    const res = await request(server())
      .get('/api/v1/notifications?page=1&limit=100')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    return (
      res.body.data as Array<{
        message: string;
        complaintId: string | null;
      }>
    ).filter((item) => item.complaintId === targetComplaintId);
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDemoAccounts();
    await cleanupV3Data();

    const v3Citizen = await prisma.user.findUniqueOrThrow({
      where: { email: V3_CITIZEN_EMAIL },
    });
    const se = await prisma.user.findUniqueOrThrow({
      where: { email: 'se@quejas.local' },
    });
    v3CiudadanoId = v3Citizen.id;
    seId = se.id;

    const type = await prisma.complaintType.findFirstOrThrow({
      where: { active: true },
      orderBy: { name: 'asc' },
    });
    typeId = type.id;

    adminToken = await login('admin@quejas.local', 'Admin12345!', 'admin');
    supportToken = await login(
      'soporte@quejas.local',
      'Soporte12345!',
      'admin',
    );
    seToken = await login('se@quejas.local', 'Agente12345!', 'admin');
    ciudadanoToken = await login(V3_CITIZEN_EMAIL, 'Ciudadano12345!', 'app');
    demoCiudadanoToken = await login(
      'ciudadano@quejas.local',
      'Ciudadano12345!',
      'app',
    );
  });

  afterAll(async () => {
    await cleanupV3Data();
    await app.close();
  });

  it('flujo v3: crear, asignar, marcar REALIZADO, calificar, comentar, reabrir y ver historial', async () => {
    complaintId = await createComplaint('flujo');

    const initialUnread = await request(server())
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(initialUnread.body).toMatchObject({
      success: true,
      data: { count: expect.any(Number) },
    });
    const unreadBefore = initialUnread.body.data.count as number;

    await request(server())
      .patch(`/api/v1/complaints/${complaintId}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);

    const finished = await request(server())
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'EN_PROCESO' })
      .expect(200);
    expect(finished.body).toMatchObject({
      success: true,
      data: {
        id: complaintId,
        status: 'EN_PROCESO',
      },
    });

    const resolved = await request(server())
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'REALIZADO' })
      .expect(200);
    expect(resolved.body).toMatchObject({
      success: true,
      data: {
        id: complaintId,
        status: 'REALIZADO',
        resolvedAt: expect.any(String),
        rating: null,
        ratingComment: null,
        ratedAt: null,
        reopenedCount: 0,
      },
    });

    const unreadAfterStatus = await request(server())
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(unreadAfterStatus.body.data.count).toBe(unreadBefore + 2);

    const rated = await request(server())
      .post(`/api/v1/complaints/${complaintId}/rating`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({ rating: 4, comment: 'Buen trabajo' })
      .expect(201);
    expect(rated.body).toMatchObject({
      success: true,
      data: {
        id: complaintId,
        status: 'REALIZADO',
        rating: 4,
        ratingComment: 'Buen trabajo',
        ratedAt: expect.any(String),
        resolvedAt: expect.any(String),
        reopenedCount: 0,
      },
    });

    const secondRating = await request(server())
      .post(`/api/v1/complaints/${complaintId}/rating`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({ rating: 5 })
      .expect(409);
    expect(secondRating.body).toMatchObject({
      success: false,
      message: 'Ya calificaste esta queja',
      error: { code: 'CONFLICT' },
    });

    const messageBody = 'Sigo con el problema';
    const createdMessage = await request(server())
      .post(`/api/v1/complaints/${complaintId}/messages`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({ body: messageBody })
      .expect(201);
    expect(createdMessage.body).toMatchObject({
      success: true,
      data: {
        id: expect.any(String),
        body: messageBody,
        author: {
          id: v3CiudadanoId,
          name: 'V3',
          lastname: 'Ciudadano',
        },
        createdAt: expect.any(String),
      },
    });

    const messages = await request(server())
      .get(`/api/v1/complaints/${complaintId}/messages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(messages.body.data).toEqual([
      expect.objectContaining({
        body: messageBody,
        author: {
          id: v3CiudadanoId,
          name: 'V3',
          lastname: 'Ciudadano',
        },
      }),
    ]);

    const reopened = await request(server())
      .post(`/api/v1/complaints/${complaintId}/reopen`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(201);
    expect(reopened.body).toMatchObject({
      success: true,
      data: {
        id: complaintId,
        status: 'EN_PROCESO',
        rating: 4,
        ratingComment: 'Buen trabajo',
        resolvedAt: null,
        reopenedCount: 1,
      },
    });

    const secondReopen = await request(server())
      .post(`/api/v1/complaints/${complaintId}/reopen`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(409);
    expect(secondReopen.body).toMatchObject({
      success: false,
      message: 'Solo puedes reabrir una queja marcada como realizada',
      error: { code: 'CONFLICT' },
    });

    const seNotifications = await notificationsFor(seToken, complaintId);
    const seMessages = seNotifications.map((item) => item.message);
    expect(seMessages).toEqual(
      expect.arrayContaining([
        'Se te asignó una nueva queja.',
        'Nuevo mensaje del ciudadano en la queja.',
        'El ciudadano reabrió la queja.',
      ]),
    );

    const history = await request(server())
      .get(`/api/v1/complaints/${complaintId}/history`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const actions = (
      history.body.data as Array<{
        action: string;
        actor: { id: string } | null;
        details: object | null;
        createdAt: string;
      }>
    ).map((entry) => entry.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'complaint.assign',
        'complaint.status',
        'complaint.rating',
        'complaint.message',
        'complaint.reopen',
      ]),
    );
    for (const entry of history.body.data as Array<Record<string, unknown>>) {
      expect(entry).toHaveProperty('id');
      expect(entry).toHaveProperty('action');
      expect(entry).toHaveProperty('actor');
      expect(entry).toHaveProperty('details');
      expect(entry).toHaveProperty('createdAt');
    }
    const timestamps = (history.body.data as Array<{ createdAt: string }>).map(
      (entry) => new Date(entry.createdAt).getTime(),
    );
    expect([...timestamps].sort((a, b) => a - b)).toEqual(timestamps);

    const citizenHistory = await request(server())
      .get(`/api/v1/complaints/${complaintId}/history`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(citizenHistory.body.data.length).toBe(history.body.data.length);

    const seHistory = await request(server())
      .get(`/api/v1/complaints/${complaintId}/history`)
      .set('Authorization', `Bearer ${seToken}`)
      .expect(200);
    expect(seHistory.body.data.length).toBe(history.body.data.length);
  });

  it('unread-count se limpia al marcar todas como leídas', async () => {
    const before = await request(server())
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(before.body.data.count).toBeGreaterThanOrEqual(1);

    await request(server())
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);

    const after = await request(server())
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(after.body).toMatchObject({
      success: true,
      data: { count: 0 },
    });
  });

  it('export CSV devuelve text/csv con BOM, encabezados, filas escapadas y acepta filtros', async () => {
    const res = await request(server())
      .get('/api/v1/complaints/export')
      .query({ status: 'EN_PROCESO', q: PREFIX })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-type']).toContain('charset=utf-8');
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="quejas-\d{8}-\d{4}\.csv"$/,
    );
    expect(res.text.charCodeAt(0)).toBe(0xfeff);
    const lines = res.text.slice(1).split('\n');
    expect(lines[0]).toBe(
      'id,descripcion,tipo,estado,ciudadano,ci,creada,asignada,cerrada,calificacion,reabierta_veces,prioridad,vencida,motivo_anulacion',
    );
    const row = lines.find((line) => line.startsWith(complaintId));
    expect(row).toBeDefined();
    expect(row).toContain('""comillas""');
    expect(row).toContain(',V3 Ciudadano,');
    expect(row).toContain(',EN_PROCESO,');
    expect(row).toContain(',4,1');

    const invalidRange = await request(server())
      .get('/api/v1/complaints/export')
      .query({
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-01-01T00:00:00.000Z',
      })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    expect(invalidRange.body).toMatchObject({
      success: false,
      message: 'El rango de fechas no es válido',
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('analytics devuelve la forma completa y refleja la queja calificada/reabierta', async () => {
    const res = await request(server())
      .get('/api/v1/complaints/analytics')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);

    expect(res.body.success).toBe(true);
    const data = res.body.data;
    expect(typeof data.total).toBe('number');
    expect(data.porEstado).toEqual({
      PENDIENTE: expect.any(Number),
      EN_PROCESO: expect.any(Number),
      REALIZADO: expect.any(Number),
      ANULADA: expect.any(Number),
    });
    expect(Array.isArray(data.porTipo)).toBe(true);
    for (const item of data.porTipo) {
      expect(item).toEqual({
        id: expect.any(String),
        name: expect.any(String),
        count: expect.any(Number),
      });
    }
    expect(
      data.promedioResolucionHoras === null ||
        typeof data.promedioResolucionHoras === 'number',
    ).toBe(true);
    expect(typeof data.promedioCalificacion).toBe('number');
    expect(data.promedioCalificacion).toBeGreaterThanOrEqual(1);
    expect(data.promedioCalificacion).toBeLessThanOrEqual(5);
    expect(data.totalCalificadas).toBeGreaterThanOrEqual(1);
    expect(data.reabiertas).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(data.porAgente)).toBe(true);
    const seRow = (data.porAgente as Array<Record<string, unknown>>).find(
      (agent) => agent.id === seId,
    );
    expect(seRow).toMatchObject({
      id: seId,
      name: expect.any(String),
      lastname: expect.any(String),
      asignadas: expect.any(Number),
      resueltas: expect.any(Number),
    });
    expect(data.serieUltimos14Dias).toHaveLength(14);
    for (const day of data.serieUltimos14Dias as Array<{
      date: string;
      count: number;
    }>) {
      expect(day.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(typeof day.count).toBe('number');
    }
  });

  it('control de roles y acceso ajeno (403 y 404)', async () => {
    const forbiddenAnalytics = await request(server())
      .get('/api/v1/complaints/analytics')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(403);
    expect(forbiddenAnalytics.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    await request(server())
      .get('/api/v1/complaints/analytics')
      .set('Authorization', `Bearer ${seToken}`)
      .expect(403);

    await request(server())
      .get('/api/v1/complaints/export')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(403);

    await request(server())
      .get('/api/v1/complaints/export')
      .set('Authorization', `Bearer ${seToken}`)
      .expect(403);

    for (const [method, path, body] of [
      ['get', `/api/v1/complaints/${complaintId}/history`, undefined],
      ['get', `/api/v1/complaints/${complaintId}/messages`, undefined],
      ['post', `/api/v1/complaints/${complaintId}/messages`, { body: 'Hola' }],
      ['post', `/api/v1/complaints/${complaintId}/rating`, { rating: 5 }],
      ['post', `/api/v1/complaints/${complaintId}/reopen`, {}],
    ] as Array<['get' | 'post', string, Record<string, unknown> | undefined]>) {
      const req = request(server())
        [method](path)
        .set('Authorization', `Bearer ${demoCiudadanoToken}`);
      if (body) req.send(body);
      const res = await req.expect(404);
      expect(res.body).toMatchObject({
        success: false,
        message: 'Queja no encontrada',
        error: { code: 'NOT_FOUND' },
      });
    }

    await request(server())
      .post(`/api/v1/complaints/${complaintId}/reopen`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);

    await request(server())
      .post(`/api/v1/complaints/${complaintId}/rating`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rating: 5 })
      .expect(403);

    await request(server())
      .post(`/api/v1/complaints/${complaintId}/messages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ body: 'Hola' })
      .expect(403);

    const unassignedId = await createComplaint('sin-asignar');
    await request(server())
      .get(`/api/v1/complaints/${unassignedId}/history`)
      .set('Authorization', `Bearer ${seToken}`)
      .expect(404);
    await request(server())
      .get(`/api/v1/complaints/${unassignedId}/messages`)
      .set('Authorization', `Bearer ${seToken}`)
      .expect(404);

    const badRating = await request(server())
      .post(`/api/v1/complaints/${complaintId}/rating`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({ rating: 6 })
      .expect(400);
    expect(badRating.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const badMessage = await request(server())
      .post(`/api/v1/complaints/${complaintId}/messages`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({ body: '' })
      .expect(400);
    expect(badMessage.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('rating y reopen en estados inválidos responden 409 con mensajes del contrato', async () => {
    const pendingId = await createComplaint('pendiente');

    const ratingPending = await request(server())
      .post(`/api/v1/complaints/${pendingId}/rating`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({ rating: 5 })
      .expect(409);
    expect(ratingPending.body).toMatchObject({
      success: false,
      message: 'Solo puedes calificar una queja resuelta',
      error: { code: 'CONFLICT' },
    });

    const reopenPending = await request(server())
      .post(`/api/v1/complaints/${pendingId}/reopen`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(409);
    expect(reopenPending.body).toMatchObject({
      success: false,
      message: 'Solo puedes reabrir una queja marcada como realizada',
      error: { code: 'CONFLICT' },
    });
  });
});
