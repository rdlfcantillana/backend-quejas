import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { createTestApp } from './test-app';
import { PrismaService } from '../src/config/prisma.service';
import type { Role } from '../generated/client';

const PREFIX = 'e2e.v4.';
const TYPE_PREFIX = 'e2e.v4.tipo.';
const USER_PREFIX = 'e2e.v4.';
const SUFFIX = `${Date.now()}`;

describe('v4 endpoints (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let supportToken: string;
  let seToken: string;
  let ciudadanoToken: string;
  let adminId: string;
  let supportId: string;
  let seId: string;
  let ciudadanoId: string;
  let typeId: string;
  let activeTypeName: string;
  let inactiveTypeId: string;
  let baseComplaintId: string;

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
    const accounts: Array<{ email: string; password: string; role: Role }> = [
      { email: 'admin@quejas.local', password: 'Admin12345!', role: 'ADMIN' },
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

  async function cleanupData() {
    const complaints = await prisma.complaint.findMany({
      where: { description: { startsWith: PREFIX } },
      select: { id: true },
    });
    const ids = complaints.map((complaint) => complaint.id);
    if (ids.length > 0) {
      await prisma.complaint.updateMany({
        where: { id: { in: ids } },
        data: { duplicateOfId: null },
      });
      await prisma.notification.deleteMany({
        where: { complaintId: { in: ids } },
      });
      await prisma.complaintMessage.deleteMany({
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
    await prisma.responseTemplate.deleteMany({
      where: { title: { startsWith: PREFIX } },
    });
    await prisma.setting.deleteMany({
      where: { key: { in: ['org.name', 'org.supportEmail'] } },
    });
    const tempUsers = await prisma.user.findMany({
      where: { email: { startsWith: USER_PREFIX } },
      select: { id: true },
    });
    const userIds = tempUsers.map((user) => user.id);
    if (userIds.length > 0) {
      await prisma.refreshToken.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.auditLog.deleteMany({
        where: { entityType: 'User', entityId: { in: userIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.auditLog.deleteMany({
      where: { OR: [{ action: 'settings.update' }] },
    });
    await prisma.complaintType.deleteMany({
      where: { name: { startsWith: TYPE_PREFIX } },
    });
  }

  async function createComplaint(label: string): Promise<string> {
    const res = await request(server())
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({
        description: `${PREFIX}${label}.${SUFFIX}`,
        typeId,
      })
      .expect(201);
    return res.body.data.id as string;
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDemoAccounts();
    await cleanupData();

    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@quejas.local' },
    });
    const support = await prisma.user.findUniqueOrThrow({
      where: { email: 'soporte@quejas.local' },
    });
    const se = await prisma.user.findUniqueOrThrow({
      where: { email: 'se@quejas.local' },
    });
    const ciudadano = await prisma.user.findUniqueOrThrow({
      where: { email: 'ciudadano@quejas.local' },
    });
    adminId = admin.id;
    supportId = support.id;
    seId = se.id;
    ciudadanoId = ciudadano.id;

    const type = await prisma.complaintType.findFirstOrThrow({
      where: { active: true },
      orderBy: { name: 'asc' },
    });
    typeId = type.id;
    activeTypeName = type.name;
    const inactive = await prisma.complaintType.create({
      data: { name: `${TYPE_PREFIX}inactivo.${SUFFIX}`, active: false },
    });
    inactiveTypeId = inactive.id;

    adminToken = await login('admin@quejas.local', 'Admin12345!', 'admin');
    supportToken = await login(
      'soporte@quejas.local',
      'Soporte12345!',
      'admin',
    );
    seToken = await login('se@quejas.local', 'Agente12345!', 'admin');
    ciudadanoToken = await login(
      'ciudadano@quejas.local',
      'Ciudadano12345!',
      'app',
    );
  });

  afterAll(async () => {
    await cleanupData();
    await app.close();
  });

  it('crear queja nace MEDIA con SLA de 72h y notifica a SUPPORT y ADMIN activos', async () => {
    const res = await request(server())
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({
        description: `${PREFIX}base.${SUFFIX}`,
        typeId,
      })
      .expect(201);

    baseComplaintId = res.body.data.id as string;
    expect(res.body.data).toMatchObject({
      id: baseComplaintId,
      priority: 'MEDIA',
      dueAt: expect.any(String),
      duplicateOfId: null,
      rating: null,
      resolvedAt: null,
      reopenedCount: 0,
    });

    const diffHours =
      (new Date(res.body.data.dueAt).getTime() -
        new Date(res.body.data.createdAt).getTime()) /
      3600000;
    expect(diffHours).toBeGreaterThan(71.9);
    expect(diffHours).toBeLessThan(72.1);

    for (const [token, expectedUserId] of [
      [supportToken, supportId],
      [adminToken, adminId],
    ] as Array<[string, string]>) {
      const notifications = await request(server())
        .get('/api/v1/notifications?page=1&limit=100')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const found = (
        notifications.body.data as Array<{
          userId?: string;
          complaintId: string | null;
          message: string;
        }>
      ).find(
        (item) =>
          item.complaintId === baseComplaintId &&
          item.message === `Nueva queja recibida: ${activeTypeName}.`,
      );
      expect(found).toEqual({
        id: expect.any(String),
        message: `Nueva queja recibida: ${activeTypeName}.`,
        read: false,
        complaintId: baseComplaintId,
        createdAt: expect.any(String),
      });
      expect(expectedUserId).toBeTruthy();
    }
  });

  it('GET /notifications?unread=true filtra no leídas y cada item incluye complaintId', async () => {
    const created = await prisma.notification.create({
      data: {
        userId: ciudadanoId,
        complaintId: baseComplaintId,
        message: `${PREFIX}unread.${SUFFIX}`,
      },
    });

    const unread = await request(server())
      .get('/api/v1/notifications?unread=true&page=1&limit=100')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    const unreadItems = unread.body.data as Array<{
      id: string;
      read: boolean;
      complaintId: string | null;
    }>;
    expect(unreadItems.every((item) => item.read === false)).toBe(true);
    expect(unreadItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: created.id,
          complaintId: baseComplaintId,
          read: false,
        }),
      ]),
    );

    await request(server())
      .patch(`/api/v1/notifications/${created.id}/read`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);

    const unreadAfter = await request(server())
      .get('/api/v1/notifications?unread=true&page=1&limit=100')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(
      (unreadAfter.body.data as Array<{ id: string }>).some(
        (item) => item.id === created.id,
      ),
    ).toBe(false);
  });

  it('PATCH /complaints/:id edita descripción/tipo/prioridad, recalcula dueAt y valida permisos', async () => {
    const id = await createComplaint('editar');
    const before = await request(server())
      .get(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const edited = await request(server())
      .patch(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'ALTA', description: `${PREFIX}editada.${SUFFIX}` })
      .expect(200);

    expect(edited.body.data).toMatchObject({
      id,
      description: `${PREFIX}editada.${SUFFIX}`,
      priority: 'ALTA',
      duplicateOf: null,
      duplicateOfId: null,
    });
    const beforeDue = new Date(before.body.data.dueAt).getTime();
    const afterDue = new Date(edited.body.data.dueAt).getTime();
    expect(afterDue).toBeLessThan(beforeDue);
    const diffHours = (afterDue - Date.now()) / 3600000;
    expect(diffHours).toBeGreaterThan(23.8);
    expect(diffHours).toBeLessThan(24.2);

    const history = await request(server())
      .get(`/api/v1/complaints/${id}/history`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (history.body.data as Array<{ action: string }>).some(
        (entry) => entry.action === 'complaint.edit',
      ),
    ).toBe(true);

    const supportPriority = await request(server())
      .patch(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ priority: 'BAJA' })
      .expect(200);
    expect(supportPriority.body.data).toMatchObject({
      id,
      description: `${PREFIX}editada.${SUFFIX}`,
      priority: 'BAJA',
    });

    const supportDescription = await request(server())
      .patch(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ description: `${PREFIX}no permitida.${SUFFIX}` })
      .expect(403);
    expect(supportDescription.body).toMatchObject({
      success: false,
      message:
        'Solo un administrador puede editar la descripción o el tipo de la queja',
      error: { code: 'FORBIDDEN' },
    });

    const supportType = await request(server())
      .patch(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ typeId: inactiveTypeId })
      .expect(403);
    expect(supportType.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    const empty = await request(server())
      .patch(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(400);
    expect(empty.body).toMatchObject({
      success: false,
      message: 'Debes indicar al menos un campo para editar',
      error: { code: 'VALIDATION_ERROR' },
    });

    const inactive = await request(server())
      .patch(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ typeId: inactiveTypeId })
      .expect(400);
    expect(inactive.body).toMatchObject({
      success: false,
      message: 'El tipo de queja no existe o está inactivo',
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('POST /complaints/:id/duplicate marca duplicada, notifica al ciudadano y rechaza repetir', async () => {
    const originalId = await createComplaint('original');
    const duplicateId = await createComplaint('duplicada');

    const duplicated = await request(server())
      .post(`/api/v1/complaints/${duplicateId}/duplicate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ duplicateOfId: originalId })
      .expect(201);

    expect(duplicated.body.data).toMatchObject({
      id: duplicateId,
      status: 'REALIZADO',
      resolvedAt: expect.any(String),
      duplicateOfId: originalId,
      duplicateOf: {
        id: originalId,
        description: `${PREFIX}original.${SUFFIX}`,
      },
    });

    const notifications = await request(server())
      .get('/api/v1/notifications?page=1&limit=100')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(
      (
        notifications.body.data as Array<{
          complaintId: string | null;
          message: string;
        }>
      ).some(
        (item) =>
          item.complaintId === duplicateId &&
          item.message === 'Tu queja se marcó como duplicada de otra.',
      ),
    ).toBe(true);

    const again = await request(server())
      .post(`/api/v1/complaints/${duplicateId}/duplicate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ duplicateOfId: originalId })
      .expect(409);
    expect(again.body).toMatchObject({
      success: false,
      message: 'La queja ya fue marcada como duplicada',
      error: { code: 'CONFLICT' },
    });

    const thirdId = await createComplaint('self');
    const self = await request(server())
      .post(`/api/v1/complaints/${thirdId}/duplicate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ duplicateOfId: thirdId })
      .expect(400);
    expect(self.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    await request(server())
      .post(`/api/v1/complaints/${thirdId}/duplicate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ duplicateOfId: '00000000-0000-4000-8000-000000000000' })
      .expect(404);

    await request(server())
      .post(`/api/v1/complaints/${thirdId}/duplicate`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ duplicateOfId: originalId })
      .expect(403);
  });

  it('bulk-assign, bulk-unassign y bulk-delete respetan roles, omiten y responden updated/skipped', async () => {
    const c1 = await createComplaint('bulk1');
    const c2 = await createComplaint('bulk2');
    const c3 = await createComplaint('bulk3');
    await request(server())
      .patch(`/api/v1/complaints/${c3}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);

    await request(server())
      .post('/api/v1/complaints/bulk-assign')
      .set('Authorization', `Bearer ${seToken}`)
      .send({ ids: [c1], assignedToId: seId })
      .expect(403);

    const invalidAssignee = await request(server())
      .post('/api/v1/complaints/bulk-assign')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ ids: [c1], assignedToId: ciudadanoId })
      .expect(400);
    expect(invalidAssignee.body).toMatchObject({
      success: false,
      message: 'El usuario asignado debe ser un agente SE activo',
      error: { code: 'VALIDATION_ERROR' },
    });

    const assigned = await request(server())
      .post('/api/v1/complaints/bulk-assign')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({
        ids: [c1, c2, c3, '00000000-0000-4000-8000-000000000000'],
        assignedToId: seId,
      })
      .expect(201);
    expect(assigned.body.data).toEqual({ updated: 2, skipped: 2 });

    const c1Detail = await request(server())
      .get(`/api/v1/complaints/${c1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(c1Detail.body.data.assignedTo).toMatchObject({ id: seId });

    await request(server())
      .patch(`/api/v1/complaints/${c2}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'EN_PROCESO' })
      .expect(200);
    const c2Realizado = await request(server())
      .patch(`/api/v1/complaints/${c2}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'REALIZADO' })
      .expect(200);
    expect(c2Realizado.body.data.status).toBe('REALIZADO');

    const unassigned = await request(server())
      .post('/api/v1/complaints/bulk-unassign')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ ids: [c1, c2, c3] })
      .expect(201);
    expect(unassigned.body.data).toEqual({ updated: 2, skipped: 1 });

    const noPermDelete = await request(server())
      .post('/api/v1/complaints/bulk-delete')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ ids: [c1] })
      .expect(403);
    expect(noPermDelete.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    const deleted = await request(server())
      .post('/api/v1/complaints/bulk-delete')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ids: [c1, c2, c3, '00000000-0000-4000-8000-000000000000'],
      })
      .expect(201);
    expect(deleted.body.data).toEqual({ updated: 3, skipped: 1 });

    for (const id of [c1, c2, c3]) {
      const stored = await prisma.complaint.findUniqueOrThrow({
        where: { id },
      });
      expect(stored.deletedAt).not.toBeNull();
      await request(server())
        .get(`/api/v1/complaints/${id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    }

    const assignAudits = await prisma.auditLog.count({
      where: {
        entityType: 'Complaint',
        entityId: c1,
        action: 'complaint.assign',
      },
    });
    expect(assignAudits).toBeGreaterThanOrEqual(1);
  });

  it('filtros priority, unassigned, overdue, createdById y sort/order en /complaints y /complaints/assigned', async () => {
    const q = `${PREFIX}sort.`;
    const createSorted = async (label: string): Promise<string> => {
      const res = await request(server())
        .post('/api/v1/complaints')
        .set('Authorization', `Bearer ${ciudadanoToken}`)
        .send({
          description: `${q}${label}.${SUFFIX}`,
          typeId,
        })
        .expect(201);
      return res.body.data.id as string;
    };
    const s1 = await createSorted('s1');
    const s2 = await createSorted('s2');
    const s3 = await createSorted('s3');
    await request(server())
      .patch(`/api/v1/complaints/${s1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'ALTA' })
      .expect(200);
    await request(server())
      .patch(`/api/v1/complaints/${s2}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'BAJA' })
      .expect(200);
    await prisma.complaint.update({
      where: { id: s3 },
      data: { dueAt: new Date(Date.now() - 60_000) },
    });

    const sorted = await request(server())
      .get('/api/v1/complaints')
      .query({ q, sort: 'priority', order: 'asc', limit: 100 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const sortedIds = (sorted.body.data as Array<{ id: string }>).map(
      (item) => item.id,
    );
    expect(sortedIds).toEqual([s2, s3, s1]);
    expect(sorted.body.data[0]).toMatchObject({
      priority: 'BAJA',
      dueAt: expect.any(String),
      rating: null,
      duplicateOfId: null,
    });

    const invalidSort = await request(server())
      .get('/api/v1/complaints')
      .query({ sort: 'hack' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    expect(invalidSort.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const overdue = await request(server())
      .get('/api/v1/complaints')
      .query({ q, overdue: true, limit: 100 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const overdueIds = (overdue.body.data as Array<{ id: string }>).map(
      (item) => item.id,
    );
    expect(overdueIds).toEqual([s3]);

    await request(server())
      .patch(`/api/v1/complaints/${s1}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);
    await request(server())
      .patch(`/api/v1/complaints/${s1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'ALTA' })
      .expect(200);
    await prisma.complaint.update({
      where: { id: s1 },
      data: { dueAt: new Date(Date.now() - 60_000) },
    });

    const unassigned = await request(server())
      .get('/api/v1/complaints')
      .query({ q, unassigned: true, limit: 100 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const unassignedIds = (unassigned.body.data as Array<{ id: string }>).map(
      (item) => item.id,
    );
    expect(unassignedIds.sort()).toEqual([s2, s3].sort());

    const onlyCitizen = await request(server())
      .get('/api/v1/complaints')
      .query({ q, createdById: ciudadanoId, priority: 'ALTA', limit: 100 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (onlyCitizen.body.data as Array<{ id: string }>).map((i) => i.id),
    ).toEqual([s1]);

    const assignedOverdue = await request(server())
      .get('/api/v1/complaints/assigned')
      .query({ q, overdue: true, priority: 'ALTA', limit: 100 })
      .set('Authorization', `Bearer ${seToken}`)
      .expect(200);
    expect(
      (assignedOverdue.body.data as Array<{ id: string }>).map((i) => i.id),
    ).toEqual([s1]);
  });

  it('response-templates CRUD, visibilidad por rol y validaciones', async () => {
    const created = await request(server())
      .post('/api/v1/response-templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: `${PREFIX}Plantilla A`, body: 'Cuerpo inicial' })
      .expect(201);
    const templateId = created.body.data.id as string;
    expect(created.body.data).toEqual({
      id: templateId,
      title: `${PREFIX}Plantilla A`,
      body: 'Cuerpo inicial',
      active: true,
    });

    const second = await request(server())
      .post('/api/v1/response-templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: `${PREFIX}Plantilla B`, body: 'Otro cuerpo' })
      .expect(201);

    const forSupport = await request(server())
      .get('/api/v1/response-templates')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    expect(
      (forSupport.body.data as Array<{ id: string; title: string }>)
        .filter((item) => item.title.startsWith(PREFIX))
        .map((item) => item.id),
    ).toEqual([templateId, second.body.data.id]);

    const forSe = await request(server())
      .get('/api/v1/response-templates')
      .set('Authorization', `Bearer ${seToken}`)
      .expect(200);
    expect(Array.isArray(forSe.body.data)).toBe(true);

    const updated = await request(server())
      .patch(`/api/v1/response-templates/${templateId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: `${PREFIX}Plantilla A2`, active: false })
      .expect(200);
    expect(updated.body.data).toEqual({
      id: templateId,
      title: `${PREFIX}Plantilla A2`,
      body: 'Cuerpo inicial',
      active: false,
    });

    const supportInactive = await request(server())
      .get('/api/v1/response-templates?includeInactive=true')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    expect(
      (supportInactive.body.data as Array<{ id: string }>).some(
        (item) => item.id === templateId,
      ),
    ).toBe(false);

    const adminInactive = await request(server())
      .get('/api/v1/response-templates?includeInactive=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (adminInactive.body.data as Array<{ id: string }>).some(
        (item) => item.id === templateId,
      ),
    ).toBe(true);

    await request(server())
      .post('/api/v1/response-templates')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ title: 'No permitido', body: 'Cuerpo' })
      .expect(403);
    await request(server())
      .patch(`/api/v1/response-templates/${templateId}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ active: true })
      .expect(403);
    await request(server())
      .delete(`/api/v1/response-templates/${templateId}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(403);

    const invalid = await request(server())
      .post('/api/v1/response-templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'a', body: '' })
      .expect(400);
    expect(invalid.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const missing = await request(server())
      .patch(`/api/v1/response-templates/00000000-0000-4000-8000-000000000000`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: true })
      .expect(404);
    expect(missing.body).toMatchObject({
      success: false,
      message: 'Plantilla no encontrada',
      error: { code: 'NOT_FOUND' },
    });

    const removed = await request(server())
      .delete(`/api/v1/response-templates/${templateId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(removed.body).toMatchObject({
      success: true,
      message: 'Plantilla eliminada correctamente',
    });

    const afterDelete = await request(server())
      .get('/api/v1/response-templates?includeInactive=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (afterDelete.body.data as Array<{ id: string }>).some(
        (item) => item.id === templateId,
      ),
    ).toBe(false);

    await request(server())
      .delete(`/api/v1/response-templates/${templateId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  it('GET /audit pagina, filtra acción exacta/prefijo, actor, entidad y fechas; solo ADMIN', async () => {
    const res = await request(server())
      .get('/api/v1/audit')
      .query({ action: 'complaint.edit', entityType: 'Complaint', limit: 50 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body).toMatchObject({
      success: true,
      meta: {
        page: 1,
        limit: 50,
        total: expect.any(Number),
        totalPages: expect.any(Number),
      },
    });
    const items = res.body.data as Array<{
      id: string;
      action: string;
      entityType: string;
      entityId: string | null;
      actor: { id: string; name: string; lastname: string } | null;
      details: Record<string, unknown> | null;
      createdAt: string;
    }>;
    expect(items.length).toBeGreaterThanOrEqual(1);
    for (const item of items) {
      expect(item.action).toBe('complaint.edit');
      expect(item.entityType).toBe('Complaint');
      expect(item.actor).toMatchObject({
        id: expect.any(String),
        name: expect.any(String),
        lastname: expect.any(String),
      });
      expect(item.details).toEqual(expect.any(Object));
    }

    const prefix = await request(server())
      .get('/api/v1/audit')
      .query({ action: 'complaint.*', actorId: adminId, limit: 100 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const prefixItems = prefix.body.data as Array<{ action: string }>;
    expect(
      prefixItems.every((item) => item.action.startsWith('complaint.')),
    ).toBe(true);
    expect(prefixItems.some((item) => item.action === 'complaint.edit')).toBe(
      true,
    );

    const now = new Date();
    const from = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    const to = new Date(now.getTime() + 60 * 1000).toISOString();
    const ranged = await request(server())
      .get('/api/v1/audit')
      .query({ action: 'complaint.edit', from, to })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(ranged.body.meta.total).toBeGreaterThanOrEqual(1);

    const invalidRange = await request(server())
      .get('/api/v1/audit')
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

    await request(server())
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(403);
    await request(server())
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${seToken}`)
      .expect(403);
    await request(server())
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(403);
  });

  it('GET/PATCH /settings con defaults, persistencia, roles, validación y auditoría', async () => {
    const defaults = await request(server())
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    expect(defaults.body).toEqual({
      success: true,
      message: 'Operación realizada correctamente',
      data: { orgName: 'Línea de Quejas', supportEmail: '' },
    });

    const asCitizen = await request(server())
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(asCitizen.body.data).toEqual({
      orgName: 'Línea de Quejas',
      supportEmail: '',
    });

    const anonymous = await request(server())
      .get('/api/v1/settings')
      .expect(200);
    expect(anonymous.body.data).toEqual({
      orgName: 'Línea de Quejas',
      supportEmail: '',
    });

    const updated = await request(server())
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        orgName: 'Municipalidad E2E',
        supportEmail: 'ayuda@e2e.gob',
      })
      .expect(200);
    expect(updated.body.data).toEqual({
      orgName: 'Municipalidad E2E',
      supportEmail: 'ayuda@e2e.gob',
    });

    const readBySe = await request(server())
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${seToken}`)
      .expect(200);
    expect(readBySe.body.data).toEqual({
      orgName: 'Municipalidad E2E',
      supportEmail: 'ayuda@e2e.gob',
    });

    const publicAfterUpdate = await request(server())
      .get('/api/v1/settings')
      .expect(200);
    expect(publicAfterUpdate.body.data).toEqual({
      orgName: 'Municipalidad E2E',
      supportEmail: 'ayuda@e2e.gob',
    });

    await request(server())
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ orgName: 'No permitido' })
      .expect(403);

    const shortName = await request(server())
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orgName: 'a' })
      .expect(400);
    expect(shortName.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const badEmail = await request(server())
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ supportEmail: 'no-es-email' })
      .expect(400);
    expect(badEmail.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const emptyEmail = await request(server())
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ supportEmail: '' })
      .expect(200);
    expect(emptyEmail.body.data).toEqual({
      orgName: 'Municipalidad E2E',
      supportEmail: '',
    });

    const audit = await request(server())
      .get('/api/v1/audit')
      .query({ action: 'settings.update' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (audit.body.data as Array<{ action: string }>).some(
        (item) => item.action === 'settings.update',
      ),
    ).toBe(true);
  });

  it('users: lastLoginAt, export CSV, quejas del ciudadano, revoke-sessions y force-password-change', async () => {
    const adminRow = await prisma.user.findUniqueOrThrow({
      where: { id: adminId },
    });
    expect(adminRow.lastLoginAt).not.toBeNull();

    const users = await request(server())
      .get('/api/v1/users?limit=100')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const adminList = (
      users.body.data as Array<{ id: string; lastLoginAt: string | null }>
    ).find((user) => user.id === adminId);
    expect(adminList).toEqual(
      expect.objectContaining({ lastLoginAt: expect.any(String) }),
    );
    expect(JSON.stringify(users.body)).not.toContain('passwordHash');

    const exported = await request(server())
      .get('/api/v1/users/export')
      .query({ role: 'ADMIN', q: 'admin@quejas.local' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(exported.headers['content-type']).toContain('text/csv');
    expect(exported.headers['content-type']).toContain('charset=utf-8');
    expect(exported.headers['content-disposition']).toMatch(
      /^attachment; filename="usuarios-\d{8}\.csv"$/,
    );
    expect(exported.text.charCodeAt(0)).toBe(0xfeff);
    const userLines = exported.text.slice(1).split('\n');
    expect(userLines[0]).toBe(
      'id,nombre,apellido,ci,email,rol,activo,eliminado,ultimo_acceso,creado',
    );
    expect(userLines.length).toBeGreaterThanOrEqual(2);
    expect(userLines[1]).toContain(',admin@quejas.local,ADMIN,sí,no,');
    expect(exported.text).not.toContain('soporte@quejas.local');

    await request(server())
      .get('/api/v1/users/export')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(403);
    await request(server())
      .get('/api/v1/users/export')
      .set('Authorization', `Bearer ${seToken}`)
      .expect(403);

    const citizenComplaints = await request(server())
      .get(`/api/v1/users/${ciudadanoId}/complaints`)
      .query({ limit: 100 })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    expect(citizenComplaints.body).toMatchObject({
      success: true,
      meta: {
        page: 1,
        limit: 100,
        total: expect.any(Number),
        totalPages: expect.any(Number),
      },
    });
    expect(
      (citizenComplaints.body.data as Array<Record<string, unknown>>).every(
        (item) => 'priority' in item && 'dueAt' in item,
      ),
    ).toBe(true);
    await request(server())
      .get(`/api/v1/users/${ciudadanoId}/complaints`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(server())
      .get(`/api/v1/users/${ciudadanoId}/complaints`)
      .set('Authorization', `Bearer ${seToken}`)
      .expect(403);
    await request(server())
      .get('/api/v1/users/00000000-0000-4000-8000-000000000000/complaints')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    const passwordHash = await bcrypt.hash('Temp12345!', 12);
    const tempUser = await prisma.user.create({
      data: {
        name: 'Temp',
        lastname: 'V4',
        ci: `${SUFFIX}`.slice(-8).padStart(8, '1'),
        email: `${USER_PREFIX}temp.${SUFFIX}@quejas.local`,
        passwordHash,
        role: 'SE',
        isActive: true,
        mustChangePassword: false,
      },
    });
    await prisma.refreshToken.create({
      data: {
        userId: tempUser.id,
        tokenHash: `${PREFIX}token-1.${SUFFIX}`,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    const revoked = await request(server())
      .post(`/api/v1/users/${tempUser.id}/revoke-sessions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(revoked.body).toMatchObject({
      success: true,
      message: 'Sesiones cerradas',
    });
    expect(
      await prisma.refreshToken.count({ where: { userId: tempUser.id } }),
    ).toBe(0);

    await prisma.refreshToken.create({
      data: {
        userId: tempUser.id,
        tokenHash: `${PREFIX}token-2.${SUFFIX}`,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const forced = await request(server())
      .post(`/api/v1/users/${tempUser.id}/force-password-change`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(forced.body.message).toBe(
      'Cambio de contraseña obligatorio activado',
    );
    const storedTemp = await prisma.user.findUniqueOrThrow({
      where: { id: tempUser.id },
    });
    expect(storedTemp.mustChangePassword).toBe(true);
    expect(
      await prisma.refreshToken.count({ where: { userId: tempUser.id } }),
    ).toBe(0);

    const selfForced = await request(server())
      .post(`/api/v1/users/${adminId}/force-password-change`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    expect(selfForced.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    await request(server())
      .post(`/api/v1/users/${tempUser.id}/revoke-sessions`)
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(403);
    await request(server())
      .post(
        '/api/v1/users/00000000-0000-4000-8000-000000000000/revoke-sessions',
      )
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  it('exports de quejas/analítica y analytics con rango, days y campos nuevos', async () => {
    const overdueRows = await prisma.complaint.findMany({
      where: {
        description: { startsWith: `${PREFIX}sort.` },
        priority: 'ALTA',
        deletedAt: null,
      },
      select: { id: true },
    });
    expect(overdueRows.length).toBeGreaterThanOrEqual(1);

    const complaintsCsv = await request(server())
      .get('/api/v1/complaints/export')
      .query({
        q: `${PREFIX}sort.`,
        priority: 'ALTA',
        overdue: true,
      })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    expect(complaintsCsv.headers['content-type']).toContain('text/csv');
    expect(complaintsCsv.headers['content-disposition']).toMatch(
      /^attachment; filename="quejas-\d{8}-\d{4}\.csv"$/,
    );
    expect(complaintsCsv.text.charCodeAt(0)).toBe(0xfeff);
    const complaintLines = complaintsCsv.text.slice(1).split('\n');
    expect(complaintLines[0]).toBe(
      'id,descripcion,tipo,estado,ciudadano,ci,creada,asignada,cerrada,calificacion,reabierta_veces,prioridad,vencida,motivo_anulacion',
    );
    const overdueRow = complaintLines.find((line) =>
      line.startsWith(overdueRows[0].id),
    );
    expect(overdueRow).toBeDefined();
    expect(overdueRow).toContain(',ALTA,sí');

    const now = new Date();
    const from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const to = new Date(now.getTime() + 60 * 1000).toISOString();

    const analytics = await request(server())
      .get('/api/v1/complaints/analytics')
      .query({ from, to, days: 7 })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    const data = analytics.body.data;
    expect(data.porPrioridad).toEqual({
      BAJA: expect.any(Number),
      MEDIA: expect.any(Number),
      ALTA: expect.any(Number),
    });
    expect(typeof data.vencidas).toBe('number');
    expect(data.vencidas).toBeGreaterThanOrEqual(1);
    expect(data.sinAsignar).toEqual({
      total: expect.any(Number),
      masAntiguas: expect.any(Array),
    });
    for (const item of data.sinAsignar.masAntiguas as Array<
      Record<string, unknown>
    >) {
      expect(item).toEqual({
        id: expect.any(String),
        description: expect.any(String),
        priority: expect.any(String),
        dueAt: expect.anything(),
        createdAt: expect.any(String),
      });
    }
    expect(Array.isArray(data.topCiudadanos)).toBe(true);
    for (const citizen of data.topCiudadanos as Array<
      Record<string, unknown>
    >) {
      expect(citizen).toEqual({
        id: expect.any(String),
        name: expect.any(String),
        lastname: expect.any(String),
        count: expect.any(Number),
      });
    }
    expect(data.serieUltimos14Dias).toHaveLength(7);
    const seRow = (data.porAgente as Array<Record<string, unknown>>).find(
      (agent) => agent.id === seId,
    );
    expect(seRow).toEqual(
      expect.objectContaining({
        id: seId,
        asignadas: expect.any(Number),
        resueltas: expect.any(Number),
        vencidas: expect.any(Number),
      }),
    );

    const badRange = await request(server())
      .get('/api/v1/complaints/analytics')
      .query({
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-01-01T00:00:00.000Z',
      })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(400);
    expect(badRange.body).toMatchObject({
      success: false,
      message: 'El rango de fechas no es válido',
      error: { code: 'VALIDATION_ERROR' },
    });

    await request(server())
      .get('/api/v1/complaints/analytics')
      .query({ days: 32 })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(400);

    const analyticsCsv = await request(server())
      .get('/api/v1/complaints/analytics/export')
      .query({ from, to })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(analyticsCsv.headers['content-type']).toContain('text/csv');
    expect(analyticsCsv.headers['content-disposition']).toMatch(
      /^attachment; filename="analitica-\d{8}\.csv"$/,
    );
    expect(analyticsCsv.text.charCodeAt(0)).toBe(0xfeff);
    const analyticsLines = analyticsCsv.text.slice(1).split('\n');
    expect(analyticsLines).toEqual(
      expect.arrayContaining([
        'clave,valor',
        expect.stringMatching(/^vencidas,\d+$/),
        'Por tipo',
        'Por agente',
        'id,nombre,apellido,asignadas,resueltas,vencidas',
        'Por prioridad',
        'prioridad,total',
      ]),
    );

    await request(server())
      .get('/api/v1/complaints/analytics/export')
      .set('Authorization', `Bearer ${seToken}`)
      .expect(403);
    await request(server())
      .get('/api/v1/complaints/analytics/export')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(403);

    const badAnalyticsRange = await request(server())
      .get('/api/v1/complaints/analytics/export')
      .query({
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-01-01T00:00:00.000Z',
      })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    expect(badAnalyticsRange.body).toMatchObject({
      success: false,
      message: 'El rango de fechas no es válido',
      error: { code: 'VALIDATION_ERROR' },
    });
  });
});
