import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { createTestApp } from './test-app';
import { PrismaService } from '../src/config/prisma.service';
import type { Role } from '../generated/client';

const PREFIX = 'e2e.v5.';
const SUFFIX = `${Date.now()}`;

describe('v5 anuladas y SLA (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let supportToken: string;
  let seToken: string;
  let ciudadanoToken: string;
  let adminId: string;
  let seId: string;
  let ciudadanoId: string;
  let typeId: string;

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
    const se = await prisma.user.findUniqueOrThrow({
      where: { email: 'se@quejas.local' },
    });
    const ciudadano = await prisma.user.findUniqueOrThrow({
      where: { email: 'ciudadano@quejas.local' },
    });
    adminId = admin.id;
    seId = se.id;
    ciudadanoId = ciudadano.id;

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

  let cancelledId: string;

  it('ADMIN anula PENDIENTE asignada: guarda motivo/nota/fecha, audita, notifica, emite historial y devuelve detalle', async () => {
    cancelledId = await createComplaint('cancel-admin');
    await request(server())
      .patch(`/api/v1/complaints/${cancelledId}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);

    const res = await request(server())
      .post(`/api/v1/complaints/${cancelledId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'DUPLICADA', note: 'Ya existe otra' })
      .expect(201);

    expect(res.body).toMatchObject({
      success: true,
      data: {
        id: cancelledId,
        status: 'ANULADA',
        cancelledAt: expect.any(String),
        cancelReason: 'DUPLICADA',
        cancelNote: 'Ya existe otra',
        resolvedAt: null,
        assignedTo: { id: seId },
      },
    });

    const stored = await prisma.complaint.findUniqueOrThrow({
      where: { id: cancelledId },
    });
    expect(stored.status).toBe('ANULADA');
    expect(stored.cancelReason).toBe('DUPLICADA');
    expect(stored.cancelNote).toBe('Ya existe otra');
    expect(stored.cancelledAt).not.toBeNull();
    expect(stored.resolvedAt).toBeNull();

    const audit = await prisma.auditLog.findFirst({
      where: {
        action: 'complaint.cancel',
        entityType: 'Complaint',
        entityId: cancelledId,
      },
    });
    expect(audit).toMatchObject({
      actorId: adminId,
      details: { from: 'PENDIENTE', reason: 'DUPLICADA' },
    });

    const notifications = await prisma.notification.findMany({
      where: { complaintId: cancelledId },
    });
    expect(notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: ciudadanoId,
          message: 'Tu queja fue anulada: Duplicada.',
        }),
        expect.objectContaining({
          userId: seId,
          message: 'La queja asignada fue anulada: Duplicada.',
        }),
      ]),
    );

    const history = await request(server())
      .get(`/api/v1/complaints/${cancelledId}/history`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(history.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'complaint.cancel',
          details: { from: 'PENDIENTE', reason: 'DUPLICADA' },
        }),
      ]),
    );

    const detail = await request(server())
      .get(`/api/v1/complaints/${cancelledId}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    expect(detail.body.data).toMatchObject({
      id: cancelledId,
      status: 'ANULADA',
      cancelledAt: expect.any(String),
      cancelReason: 'DUPLICADA',
      cancelNote: 'Ya existe otra',
    });

    const listed = await request(server())
      .get('/api/v1/complaints')
      .query({ q: PREFIX, status: 'ANULADA', limit: 100 })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    expect(
      (listed.body.data as Array<{ id: string }>).some(
        (item) => item.id === cancelledId,
      ),
    ).toBe(true);

    const unassigned = await request(server())
      .get('/api/v1/complaints')
      .query({ q: PREFIX, unassigned: true, limit: 100 })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    expect(
      (unassigned.body.data as Array<{ id: string }>).some(
        (item) => item.id === cancelledId,
      ),
    ).toBe(false);
  });

  it('SUPPORT anula EN_PROCESO sin nota; valida roles, estado, motivo y longitud de nota', async () => {
    const enProcesoId = await createComplaint('cancel-en-proceso');
    await request(server())
      .patch(`/api/v1/complaints/${enProcesoId}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);
    await request(server())
      .patch(`/api/v1/complaints/${enProcesoId}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'EN_PROCESO' })
      .expect(200);

    const cancelled = await request(server())
      .post(`/api/v1/complaints/${enProcesoId}/cancel`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ reason: 'NO_PROCEDE' })
      .expect(201);
    expect(cancelled.body.data).toMatchObject({
      id: enProcesoId,
      status: 'ANULADA',
      cancelReason: 'NO_PROCEDE',
      cancelNote: null,
      resolvedAt: null,
    });

    const notifications = await prisma.notification.findMany({
      where: { complaintId: enProcesoId },
    });
    expect(notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: ciudadanoId,
          message: 'Tu queja fue anulada: No procede.',
        }),
        expect.objectContaining({
          userId: seId,
          message: 'La queja asignada fue anulada: No procede.',
        }),
      ]),
    );

    const pendingId = await createComplaint('cancel-validaciones');

    for (const token of [seToken, ciudadanoToken]) {
      const forbidden = await request(server())
        .post(`/api/v1/complaints/${pendingId}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ reason: 'DUPLICADA' })
        .expect(403);
      expect(forbidden.body).toMatchObject({
        success: false,
        error: { code: 'FORBIDDEN' },
      });
    }

    const invalidReason = await request(server())
      .post(`/api/v1/complaints/${pendingId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'OTRA' })
      .expect(400);
    expect(invalidReason.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const missingReason = await request(server())
      .post(`/api/v1/complaints/${pendingId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ note: 'sin motivo' })
      .expect(400);
    expect(missingReason.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const longNote = await request(server())
      .post(`/api/v1/complaints/${pendingId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'OTRO', note: 'x'.repeat(501) })
      .expect(400);
    expect(longNote.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const maxNote = await request(server())
      .post(`/api/v1/complaints/${pendingId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'OTRO', note: 'x'.repeat(500) })
      .expect(201);
    expect(maxNote.body.data.cancelNote).toBe('x'.repeat(500));

    const realizadoId = await prisma.complaint.create({
      data: {
        description: `${PREFIX}realizada.${SUFFIX}`,
        typeId,
        createdById: ciudadanoId,
        status: 'REALIZADO',
        resolvedAt: new Date(),
      },
    });
    const notCancellable = await request(server())
      .post(`/api/v1/complaints/${realizadoId.id}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'DUPLICADA' })
      .expect(409);
    expect(notCancellable.body).toMatchObject({
      success: false,
      message: 'Solo se puede anular una queja pendiente o en proceso',
      error: { code: 'CONFLICT' },
    });

    const alreadyCancelled = await request(server())
      .post(`/api/v1/complaints/${cancelledId}/cancel`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ reason: 'DUPLICADA' })
      .expect(409);
    expect(alreadyCancelled.body).toMatchObject({
      success: false,
      message: 'Solo se puede anular una queja pendiente o en proceso',
      error: { code: 'CONFLICT' },
    });
  });

  it('reopen recalcula dueAt, emite y no nace vencida; ANULADA no reabre', async () => {
    const id = await createComplaint('reopen-sla');
    await request(server())
      .patch(`/api/v1/complaints/${id}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);
    await request(server())
      .patch(`/api/v1/complaints/${id}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'EN_PROCESO' })
      .expect(200);
    await request(server())
      .patch(`/api/v1/complaints/${id}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'REALIZADO' })
      .expect(200);
    await prisma.complaint.update({
      where: { id },
      data: { dueAt: new Date(Date.now() - 60_000) },
    });

    const before = Date.now();
    const reopened = await request(server())
      .post(`/api/v1/complaints/${id}/reopen`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(201);
    expect(reopened.body.data).toMatchObject({
      id,
      status: 'EN_PROCESO',
      resolvedAt: null,
      reopenedCount: 1,
      cancelledAt: null,
      cancelReason: null,
      cancelNote: null,
    });
    const dueAtMs = new Date(reopened.body.data.dueAt).getTime();
    const diffHours = (dueAtMs - before) / 3600000;
    expect(diffHours).toBeGreaterThan(71.8);
    expect(diffHours).toBeLessThan(72.2);

    const overdue = await request(server())
      .get('/api/v1/complaints')
      .query({ q: `${PREFIX}reopen-sla.`, overdue: true, limit: 100 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(overdue.body.data).toEqual([]);

    const reopenCancelled = await request(server())
      .post(`/api/v1/complaints/${cancelledId}/reopen`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(409);
    expect(reopenCancelled.body).toMatchObject({
      success: false,
      message: 'Solo puedes reabrir una queja marcada como realizada',
      error: { code: 'CONFLICT' },
    });
  });

  it('analitica, filtros y export CSV excluyen ANULADA de vencidas/sinAsignar/porAgente y agregan motivo_anulacion', async () => {
    const assignedId = await createComplaint('analytics-assigned');
    const unassignedId = await createComplaint('analytics-unassigned');
    await request(server())
      .patch(`/api/v1/complaints/${assignedId}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);
    const past = new Date(Date.now() - 60_000);
    await prisma.complaint.updateMany({
      where: { id: { in: [assignedId, unassignedId] } },
      data: { dueAt: past },
    });

    const before = await request(server())
      .get('/api/v1/complaints/analytics')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    const beforeAgent = (
      before.body.data.porAgente as Array<Record<string, unknown>>
    ).find((agent) => agent.id === seId);

    await request(server())
      .post(`/api/v1/complaints/${assignedId}/cancel`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ reason: 'OTRO', note: 'Caso administrativo' })
      .expect(201);
    await request(server())
      .post(`/api/v1/complaints/${unassignedId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'FUERA_DE_ALCANCE' })
      .expect(201);

    const after = await request(server())
      .get('/api/v1/complaints/analytics')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    const data = after.body.data;
    expect(data.total).toBe(before.body.data.total);
    expect(data.anuladas).toBe(before.body.data.anuladas + 2);
    expect(data.porEstado.ANULADA).toBe(before.body.data.porEstado.ANULADA + 2);
    expect(data.porEstado.PENDIENTE).toBe(
      before.body.data.porEstado.PENDIENTE - 2,
    );
    expect(data.vencidas).toBe(before.body.data.vencidas - 2);
    expect(data.sinAsignar.total).toBe(before.body.data.sinAsignar.total - 1);
    expect(
      (data.sinAsignar.masAntiguas as Array<{ id: string }>).some(
        (item) => item.id === unassignedId,
      ),
    ).toBe(false);

    const afterAgent = (data.porAgente as Array<Record<string, unknown>>).find(
      (agent) => agent.id === seId,
    );
    const beforeAsignadas = (beforeAgent?.asignadas as number | undefined) ?? 0;
    const afterAsignadas = (afterAgent?.asignadas as number | undefined) ?? 0;
    expect(beforeAsignadas).toBeGreaterThanOrEqual(1);
    expect(afterAsignadas).toBe(beforeAsignadas - 1);
    const beforeVencidas = (beforeAgent?.vencidas as number | undefined) ?? 0;
    const afterVencidas = (afterAgent?.vencidas as number | undefined) ?? 0;
    expect(beforeVencidas).toBeGreaterThanOrEqual(1);
    expect(afterVencidas).toBe(beforeVencidas - 1);

    const overdue = await request(server())
      .get('/api/v1/complaints')
      .query({ q: PREFIX, overdue: true, limit: 100 })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    const overdueIds = (overdue.body.data as Array<{ id: string }>).map(
      (item) => item.id,
    );
    expect(overdueIds).not.toContain(assignedId);
    expect(overdueIds).not.toContain(unassignedId);

    const exported = await request(server())
      .get('/api/v1/complaints/export')
      .query({ q: PREFIX })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    const lines = exported.text.slice(1).split('\n');
    expect(lines[0]).toBe(
      'id,descripcion,tipo,estado,ciudadano,ci,creada,asignada,cerrada,calificacion,reabierta_veces,prioridad,vencida,motivo_anulacion',
    );
    const assignedLine = lines.find((line) =>
      line.startsWith(`${assignedId},`),
    );
    const unassignedLine = lines.find((line) =>
      line.startsWith(`${unassignedId},`),
    );
    expect(assignedLine).toBeDefined();
    expect(assignedLine).toContain(',ANULADA,');
    expect(assignedLine?.endsWith(',no,Otro')).toBe(true);
    expect(unassignedLine).toBeDefined();
    expect(unassignedLine?.endsWith(',no,Fuera de alcance')).toBe(true);

    const analyticsCsv = await request(server())
      .get('/api/v1/complaints/analytics/export')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const analyticsLines = analyticsCsv.text.slice(1).split('\n');
    expect(analyticsLines).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^anuladas,\d+$/),
        expect.stringMatching(/^realizado,\d+$/),
      ]),
    );
  });

  it('ANULADA bloquea edit/duplicate/assign/unassign/responder/status; bulks la omiten y bulk-delete la borra', async () => {
    const id = await createComplaint('bulk-anulada');
    await request(server())
      .patch(`/api/v1/complaints/${id}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);
    await request(server())
      .post(`/api/v1/complaints/${id}/cancel`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ reason: 'RETIRADA_POR_CIUDADANO' })
      .expect(201);

    const bulkAssign = await request(server())
      .post('/api/v1/complaints/bulk-assign')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ ids: [id], assignedToId: seId })
      .expect(201);
    expect(bulkAssign.body.data).toEqual({ updated: 0, skipped: 1 });

    const bulkUnassign = await request(server())
      .post('/api/v1/complaints/bulk-unassign')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ ids: [id] })
      .expect(201);
    expect(bulkUnassign.body.data).toEqual({ updated: 0, skipped: 1 });

    const blocked = 'La queja está anulada';
    const edit = await request(server())
      .patch(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'ALTA' })
      .expect(409);
    expect(edit.body).toMatchObject({
      success: false,
      message: blocked,
      error: { code: 'CONFLICT' },
    });

    const duplicate = await request(server())
      .post(`/api/v1/complaints/${id}/duplicate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ duplicateOfId: cancelledId })
      .expect(409);
    expect(duplicate.body).toMatchObject({
      success: false,
      message: blocked,
      error: { code: 'CONFLICT' },
    });

    const assign = await request(server())
      .patch(`/api/v1/complaints/${id}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(409);
    expect(assign.body).toMatchObject({
      success: false,
      message: blocked,
      error: { code: 'CONFLICT' },
    });

    const unassign = await request(server())
      .patch(`/api/v1/complaints/${id}/unassign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(409);
    expect(unassign.body).toMatchObject({
      success: false,
      message: blocked,
      error: { code: 'CONFLICT' },
    });

    const response = await request(server())
      .post(`/api/v1/complaints/${id}/responses`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ response: 'No deberia guardarse' })
      .expect(409);
    expect(response.body).toMatchObject({
      success: false,
      message: blocked,
      error: { code: 'CONFLICT' },
    });

    const status = await request(server())
      .patch(`/api/v1/complaints/${id}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'EN_PROCESO' })
      .expect(403);
    expect(status.body).toMatchObject({
      success: false,
      message: 'No puedes realizar esa transición de estado',
      error: { code: 'FORBIDDEN' },
    });

    const deleted = await request(server())
      .post('/api/v1/complaints/bulk-delete')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ids: [id] })
      .expect(201);
    expect(deleted.body.data).toEqual({ updated: 1, skipped: 0 });

    await request(server())
      .get(`/api/v1/complaints/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });
});
