import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { createTestApp } from './test-app';
import { PrismaService } from '../src/config/prisma.service';
import type { Role } from '../generated/client';

const PREFIX = 'e2e.workflow.';
const SUFFIX = `${Date.now()}`;

describe('Complaints workflow (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let supportToken: string;
  let seToken: string;
  let ciudadanoToken: string;
  let seId: string;
  let ciudadanoId: string;
  let typeId: string;
  let flowComplaintId: string;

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

  async function cleanupWorkflowData() {
    const complaints = await prisma.complaint.findMany({
      where: { description: { startsWith: PREFIX } },
      select: { id: true },
    });
    const ids = complaints.map((complaint) => complaint.id);
    if (ids.length > 0) {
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
        description: `${PREFIX}${label}.${SUFFIX}`,
        typeId,
      })
      .expect(201);
    return res.body.data.id as string;
  }

  async function notificationsFor(
    token: string,
    complaintId: string,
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
    ).filter((item) => item.complaintId === complaintId);
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDemoAccounts();
    await cleanupWorkflowData();

    const se = await prisma.user.findUniqueOrThrow({
      where: { email: 'se@quejas.local' },
    });
    const ciudadano = await prisma.user.findUniqueOrThrow({
      where: { email: 'ciudadano@quejas.local' },
    });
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
    await cleanupWorkflowData();
    await app.close();
  });

  it('flujo completo: ciudadano crea, soporte asigna, SE responde, SE cambia a REALIZADO, ciudadano ve respuesta y notificación', async () => {
    flowComplaintId = await createComplaint('flujo');

    const assigned = await request(server())
      .patch(`/api/v1/complaints/${flowComplaintId}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);
    expect(assigned.body).toMatchObject({
      success: true,
      data: {
        id: flowComplaintId,
        status: 'PENDIENTE',
        assignedTo: { id: seId },
      },
    });

    const seNotifications = await notificationsFor(seToken, flowComplaintId);
    expect(seNotifications.map((item) => item.message)).toContain(
      'Se te asignó una nueva queja.',
    );

    const responseText = `${PREFIX}respuesta.${SUFFIX}`;
    const responded = await request(server())
      .post(`/api/v1/complaints/${flowComplaintId}/responses`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ response: responseText })
      .expect(201);
    expect(responded.body).toMatchObject({
      success: true,
      data: {
        id: flowComplaintId,
        status: 'EN_PROCESO',
        assignedTo: { id: seId },
        responses: [
          {
            response: responseText,
            createdBy: { id: seId },
          },
        ],
      },
    });

    const finished = await request(server())
      .patch(`/api/v1/complaints/${flowComplaintId}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'REALIZADO' })
      .expect(200);
    expect(finished.body).toMatchObject({
      success: true,
      data: { id: flowComplaintId, status: 'REALIZADO' },
    });

    const citizenDetail = await request(server())
      .get(`/api/v1/complaints/${flowComplaintId}`)
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(citizenDetail.body).toMatchObject({
      success: true,
      data: {
        id: flowComplaintId,
        status: 'REALIZADO',
        responses: [
          {
            response: responseText,
            createdBy: { id: seId },
          },
        ],
      },
    });

    const mineResponses = await request(server())
      .get('/api/v1/complaints/mine/responses?page=1&limit=100')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);
    expect(
      (
        mineResponses.body.data as Array<{
          response: string;
          complaint: { id: string };
        }>
      ).some(
        (item) =>
          item.complaint.id === flowComplaintId &&
          item.response === responseText,
      ),
    ).toBe(true);

    const citizenNotifications = await notificationsFor(
      ciudadanoToken,
      flowComplaintId,
    );
    const messages = citizenNotifications.map((item) => item.message);
    expect(messages).toContain('Se agregó una respuesta a tu queja.');
    expect(messages).toContain('Tu queja cambió a estado Realizado.');

    const audits = await prisma.auditLog.findMany({
      where: { entityId: flowComplaintId, entityType: 'Complaint' },
      orderBy: { createdAt: 'asc' },
    });
    expect(audits.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        'complaint.assign',
        'complaint.response',
        'complaint.status',
      ]),
    );
  });

  it('SE no puede asignar ni cambiar estado de queja ajena (403/404)', async () => {
    const otherId = await createComplaint('ajena');

    const forbidden = await request(server())
      .patch(`/api/v1/complaints/${otherId}/assign`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ assignedToId: seId })
      .expect(403);
    expect(forbidden.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    const notFound = await request(server())
      .patch(`/api/v1/complaints/${otherId}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'EN_PROCESO' })
      .expect(404);
    expect(notFound.body).toMatchObject({
      success: false,
      message: 'Queja no encontrada',
      error: { code: 'NOT_FOUND' },
    });
  });

  it('solo el SE asignado cambia estado y responde; ADMIN y SUPPORT reciben 403', async () => {
    const complaintId = await createComplaint('solo-se');

    await request(server())
      .patch(`/api/v1/complaints/${complaintId}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);

    for (const token of [adminToken, supportToken]) {
      const statusRes = await request(server())
        .patch(`/api/v1/complaints/${complaintId}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'EN_PROCESO' })
        .expect(403);
      expect(statusRes.body).toMatchObject({
        success: false,
        error: { code: 'FORBIDDEN' },
      });

      const responseRes = await request(server())
        .post(`/api/v1/complaints/${complaintId}/responses`)
        .set('Authorization', `Bearer ${token}`)
        .send({ response: 'Intento sin permiso' })
        .expect(403);
      expect(responseRes.body).toMatchObject({
        success: false,
        error: { code: 'FORBIDDEN' },
      });
    }

    const stored = await prisma.complaint.findUniqueOrThrow({
      where: { id: complaintId },
    });
    expect(stored.status).toBe('PENDIENTE');
  });

  it('SE asignado no puede saltar a REALIZADO desde PENDIENTE (403)', async () => {
    const complaintId = await createComplaint('transicion-invalida');

    await request(server())
      .patch(`/api/v1/complaints/${complaintId}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);

    const res = await request(server())
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'REALIZADO' })
      .expect(403);
    expect(res.body).toMatchObject({
      success: false,
      message: 'No puedes realizar esa transición de estado',
      error: { code: 'FORBIDDEN' },
    });
  });

  it('SE no asignado no puede responder ni cambiar estado de queja ajena (404)', async () => {
    const complaintId = await createComplaint('ajena-respuesta');

    const responseRes = await request(server())
      .post(`/api/v1/complaints/${complaintId}/responses`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ response: 'Intento sin asignación' })
      .expect(404);
    expect(responseRes.body).toMatchObject({
      success: false,
      message: 'Queja no encontrada',
      error: { code: 'NOT_FOUND' },
    });

    const statusRes = await request(server())
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ status: 'EN_PROCESO' })
      .expect(404);
    expect(statusRes.body).toMatchObject({
      success: false,
      message: 'Queja no encontrada',
      error: { code: 'NOT_FOUND' },
    });

    const responses = await prisma.complaintResponse.count({
      where: { complaintId },
    });
    expect(responses).toBe(0);
  });

  it('SUPPORT puede asignar y desasignar; ADMIN puede eliminar la queja (soft)', async () => {
    const complaintId = await createComplaint('reasignar');

    const assigned = await request(server())
      .patch(`/api/v1/complaints/${complaintId}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);
    expect(assigned.body.data.assignedTo).toMatchObject({ id: seId });

    const unassigned = await request(server())
      .patch(`/api/v1/complaints/${complaintId}/unassign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);
    expect(unassigned.body.data.assignedTo).toBeNull();

    const seNotifications = await notificationsFor(seToken, complaintId);
    expect(seNotifications.map((item) => item.message)).toEqual(
      expect.arrayContaining([
        'Se te asignó una nueva queja.',
        'Se te desasignó una queja.',
      ]),
    );

    await request(server())
      .delete(`/api/v1/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const stored = await prisma.complaint.findUniqueOrThrow({
      where: { id: complaintId },
    });
    expect(stored.deletedAt).not.toBeNull();

    const detailAfterDelete = await request(server())
      .get(`/api/v1/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
    expect(detailAfterDelete.body).toMatchObject({
      success: false,
      message: 'Queja no encontrada',
      error: { code: 'NOT_FOUND' },
    });
  });

  it('ADMIN no puede asignar a un CIUDADANO (400)', async () => {
    const complaintId = await createComplaint('destino-invalido');

    const res = await request(server())
      .patch(`/api/v1/complaints/${complaintId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedToId: ciudadanoId })
      .expect(400);

    expect(res.body).toMatchObject({
      success: false,
      message: 'El usuario asignado debe ser un agente SE activo',
      error: { code: 'VALIDATION_ERROR' },
    });
    const stored = await prisma.complaint.findUniqueOrThrow({
      where: { id: complaintId },
    });
    expect(stored.assignedToId).toBeNull();
  });
});
