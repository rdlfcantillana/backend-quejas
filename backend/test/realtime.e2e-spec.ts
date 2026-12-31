import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { io, Socket } from 'socket.io-client';
import type { AddressInfo } from 'net';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/config/prisma.service';
import { RealtimeGateway } from '../src/modules/realtime/realtime.gateway';
import type { Role } from '../generated/client';

const PREFIX = 'e2e.realtime.';
const TYPE_PREFIX = 'e2e.realtime.tipo.';
const SUFFIX = `${Date.now()}`;

interface Envelope {
  event: string;
  at: string;
  [key: string]: unknown;
}

function waitForEvent<T = Record<string, unknown>>(
  socket: Socket,
  event: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 2000,
): Promise<T & Envelope> {
  return new Promise((resolve, reject) => {
    const handler = (payload: T & Envelope) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout esperando evento ${event}`));
    }, timeoutMs);
    socket.on(event, handler);
  });
}

describe('Realtime (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gateway: RealtimeGateway;
  let jwtService: JwtService;
  let baseUrl: string;
  let adminToken: string;
  let supportToken: string;
  let seToken: string;
  let ciudadanoToken: string;
  let seId: string;
  let ciudadanoId: string;
  let activeType: { id: string; name: string };
  const sockets: Socket[] = [];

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

  async function cleanupData() {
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
    await prisma.complaintType.deleteMany({
      where: { name: { startsWith: TYPE_PREFIX } },
    });
  }

  function connectClient(token: string): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = io(baseUrl, {
        path: '/socket.io',
        transports: ['websocket'],
        auth: { token },
        reconnection: false,
        forceNew: true,
      });
      const timer = setTimeout(() => {
        socket.close();
        reject(new Error('Timeout conectando socket'));
      }, 4000);
      socket.once('connect', () => {
        clearTimeout(timer);
        sockets.push(socket);
        resolve(socket);
      });
      socket.once('connect_error', (error) => {
        clearTimeout(timer);
        socket.close();
        reject(error);
      });
    });
  }

  function expectRejectedConnection(token?: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const socket = io(baseUrl, {
        path: '/socket.io',
        transports: ['websocket'],
        auth: token === undefined ? {} : { token },
        reconnection: false,
        forceNew: true,
      });
      let settled = false;
      const settle = (complete: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.close();
        complete();
      };
      const timer = setTimeout(() => {
        settle(() => reject(new Error('La conexión no fue rechazada')));
      }, 3000);
      socket.once('connect', () => {
        settle(() => reject(new Error('La conexión se estableció')));
      });
      socket.once('connect_error', (error) => {
        settle(() => resolve(error.message));
      });
      socket.once('disconnect', () => {
        settle(() =>
          reject(
            new Error(
              'La conexión recibió disconnect en vez de connect_error UNAUTHORIZED',
            ),
          ),
        );
      });
    });
  }

  async function waitForRoom(client: Socket, room: string): Promise<void> {
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      const serverSocket = gateway.server.sockets.sockets.get(client.id ?? '');
      if (serverSocket?.rooms.has(room)) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(`Timeout esperando room ${room}`);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
    gateway = app.get(RealtimeGateway);
    jwtService = app.get(JwtService);
    prisma = app.get(PrismaService);

    await resetDemoAccounts();
    await cleanupData();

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
    activeType = { id: type.id, name: type.name };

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
    for (const socket of sockets) {
      socket.close();
    }
    await cleanupData();
    await app.close();
  });

  it('flujo completo: crear queja, asignar y responder propagan eventos a las rooms correctas en menos de 2 s', async () => {
    const admin = await connectClient(adminToken);
    const support = await connectClient(supportToken);
    const se = await connectClient(seToken);
    const ciudadano = await connectClient(ciudadanoToken);

    await waitForRoom(admin, 'staff');
    await waitForRoom(support, 'staff');
    await waitForRoom(se, `user:${seId}`);
    await waitForRoom(ciudadano, `user:${ciudadanoId}`);

    const description = `${PREFIX}flujo.${SUFFIX}`;
    const createdEvent = waitForEvent<{
      complaint: { id: string; description: string; status: string };
    }>(
      admin,
      'complaint.created',
      (payload) => payload?.complaint?.description === description,
    );

    const createdRes = await request(server())
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({ description, typeId: activeType.id })
      .expect(201);
    const complaintId = createdRes.body.data.id as string;

    const created = await createdEvent;
    expect(created).toMatchObject({
      event: 'complaint.created',
      at: expect.any(String),
      complaint: {
        id: complaintId,
        description,
        status: 'PENDIENTE',
        type: { id: activeType.id, name: activeType.name },
        createdBy: { id: ciudadanoId },
      },
    });
    expect(Number.isNaN(Date.parse(created.at))).toBe(false);

    const adminUpdatedEvent = waitForEvent<{
      complaintId: string;
      assignedToId?: string;
    }>(
      admin,
      'complaint.updated',
      (payload) =>
        payload?.complaintId === complaintId && payload?.assignedToId === seId,
    );
    const seUpdatedEvent = waitForEvent<{
      complaintId: string;
      assignedToId: string;
    }>(
      se,
      'complaint.updated',
      (payload) =>
        payload?.complaintId === complaintId && payload?.assignedToId === seId,
    );
    const seNotificationEvent = waitForEvent<{
      notification: { id: string; complaintId: string; message: string };
    }>(
      se,
      'notification.created',
      (payload) => payload?.notification?.complaintId === complaintId,
    );

    await request(server())
      .patch(`/api/v1/complaints/${complaintId}/assign`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ assignedToId: seId })
      .expect(200);

    const updated = await seUpdatedEvent;
    expect(updated).toMatchObject({
      event: 'complaint.updated',
      at: expect.any(String),
      complaintId,
      assignedToId: seId,
    });
    await adminUpdatedEvent;
    const seNotification = await seNotificationEvent;
    expect(seNotification).toMatchObject({
      event: 'notification.created',
      notification: {
        complaintId,
        message: 'Se te asignó una nueva queja.',
      },
    });

    const responseText = `${PREFIX}respuesta.${SUFFIX}`;
    const citizenResponseEvent = waitForEvent<{
      complaintId: string;
      response: {
        id: string;
        response: string;
        createdBy: { id: string };
      };
    }>(
      ciudadano,
      'complaint.response.created',
      (payload) =>
        payload?.complaintId === complaintId &&
        payload?.response?.response === responseText,
    );
    const adminResponseEvent = waitForEvent<{
      complaintId: string;
      response: { response: string };
    }>(
      admin,
      'complaint.response.created',
      (payload) =>
        payload?.complaintId === complaintId &&
        payload?.response?.response === responseText,
    );
    const citizenNotificationEvent = waitForEvent<{
      notification: { complaintId: string; message: string };
    }>(
      ciudadano,
      'notification.created',
      (payload) =>
        payload?.notification?.complaintId === complaintId &&
        payload?.notification?.message ===
          'Se agregó una respuesta a tu queja.',
    );

    await request(server())
      .post(`/api/v1/complaints/${complaintId}/responses`)
      .set('Authorization', `Bearer ${seToken}`)
      .send({ response: responseText })
      .expect(201);

    const responseEvent = await citizenResponseEvent;
    expect(responseEvent).toMatchObject({
      event: 'complaint.response.created',
      at: expect.any(String),
      complaintId,
      response: {
        response: responseText,
        createdBy: { id: seId },
      },
    });
    await adminResponseEvent;
    await citizenNotificationEvent;

    const detail = await request(server())
      .get(`/api/v1/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(detail.body.data).toMatchObject({
      id: complaintId,
      status: 'EN_PROCESO',
      assignedTo: { id: seId },
    });
  });

  it('complaint-type.changed llega al staff al crear, actualizar y eliminar un tipo', async () => {
    const admin = await connectClient(adminToken);
    await waitForRoom(admin, 'staff');

    const typeName = `${TYPE_PREFIX}${SUFFIX}`;
    const createdEvent = waitForEvent<{ typeId: string; action: string }>(
      admin,
      'complaint-type.changed',
      (payload) => payload?.action === 'created',
    );
    const createdRes = await request(server())
      .post('/api/v1/complaints/types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: typeName })
      .expect(201);
    const typeId = createdRes.body.data.id as string;
    expect(await createdEvent).toMatchObject({
      event: 'complaint-type.changed',
      at: expect.any(String),
      typeId,
      action: 'created',
    });

    const updatedEvent = waitForEvent<{ typeId: string; action: string }>(
      admin,
      'complaint-type.changed',
      (payload) => payload?.action === 'updated' && payload?.typeId === typeId,
    );
    await request(server())
      .patch(`/api/v1/complaints/types/${typeId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: false })
      .expect(200);
    expect(await updatedEvent).toMatchObject({
      event: 'complaint-type.changed',
      typeId,
      action: 'updated',
    });

    const deletedEvent = waitForEvent<{ typeId: string; action: string }>(
      admin,
      'complaint-type.changed',
      (payload) => payload?.action === 'deleted' && payload?.typeId === typeId,
    );
    await request(server())
      .delete(`/api/v1/complaints/types/${typeId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(await deletedEvent).toMatchObject({
      event: 'complaint-type.changed',
      typeId,
      action: 'deleted',
    });
  });

  it('rechaza conexiones sin token con connect_error UNAUTHORIZED', async () => {
    expect(await expectRejectedConnection()).toBe('UNAUTHORIZED');
  });

  it('rechaza token inválido con connect_error UNAUTHORIZED', async () => {
    expect(await expectRejectedConnection('token-invalido')).toBe(
      'UNAUTHORIZED',
    );
  });

  it('rechaza token expirado con connect_error UNAUTHORIZED', async () => {
    const expired = jwtService.sign(
      { sub: ciudadanoId, role: 'CIUDADANO' },
      { expiresIn: '-10s' },
    );

    expect(await expectRejectedConnection(expired)).toBe('UNAUTHORIZED');
  });

  it('rechaza token válido de usuario inexistente con connect_error UNAUTHORIZED', async () => {
    const ghost = jwtService.sign(
      { sub: 'usuario-inexistente-e2e', role: 'CIUDADANO' },
      { expiresIn: '5m' },
    );

    expect(await expectRejectedConnection(ghost)).toBe('UNAUTHORIZED');
  });
});
