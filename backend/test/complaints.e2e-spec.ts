import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { createTestApp } from './test-app';
import { PrismaService } from '../src/config/prisma.service';
import type { Role } from '../generated/client';

const PREFIX = 'e2e.quejas.';
const TYPE_PREFIX = 'e2e.tipo.';
const SUFFIX = `${Date.now()}`;

function unicodeDescription(): string {
  const unit = '😀áé';
  let text = `${PREFIX}queja unicode `;
  while (text.length + unit.length <= 2000) {
    text += unit;
  }
  return text + 'a'.repeat(2000 - text.length);
}

describe('Complaints (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let supportToken: string;
  let seToken: string;
  let ciudadanoToken: string;
  let ciudadanoId: string;
  let seId: string;
  let activeType: { id: string; name: string };
  let inactiveTypeId: string;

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

  async function cleanupComplaints() {
    await prisma.complaint.deleteMany({
      where: { description: { startsWith: PREFIX } },
    });
  }

  async function cleanupTypes() {
    await prisma.complaintType.deleteMany({
      where: { name: { startsWith: TYPE_PREFIX } },
    });
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDemoAccounts();
    await cleanupComplaints();
    await cleanupTypes();

    const ciudadano = await prisma.user.findUnique({
      where: { email: 'ciudadano@quejas.local' },
    });
    const se = await prisma.user.findUnique({
      where: { email: 'se@quejas.local' },
    });
    ciudadanoId = ciudadano!.id;
    seId = se!.id;

    const active = await prisma.complaintType.findFirst({
      where: { active: true },
      orderBy: { name: 'asc' },
    });
    activeType = { id: active!.id, name: active!.name };

    const inactive = await prisma.complaintType.create({
      data: {
        name: `${TYPE_PREFIX}inactivo.${SUFFIX}`,
        active: false,
      },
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
    await cleanupComplaints();
    await cleanupTypes();
    await app.close();
  });

  it('ciudadano crea queja con descripción unicode de 2000 caracteres y la ve en /complaints/mine con type y status', async () => {
    const description = unicodeDescription();
    expect(description.length).toBe(2000);

    const created = await request(server())
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({ description, typeId: activeType.id })
      .expect(201);

    expect(created.body).toMatchObject({
      success: true,
      data: {
        id: expect.any(String),
        description,
        status: 'PENDIENTE',
        type: { id: activeType.id, name: activeType.name },
        createdBy: {
          id: ciudadanoId,
          name: expect.any(String),
          lastname: expect.any(String),
        },
        assignedTo: null,
        locationLat: null,
        locationLon: null,
      },
    });
    expect(created.body.data).not.toHaveProperty('typeId');
    expect(created.body.data).not.toHaveProperty('passwordHash');
    const complaintId = created.body.data.id as string;

    const mine = await request(server())
      .get('/api/v1/complaints/mine?page=1&limit=20')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(200);

    expect(mine.body).toMatchObject({
      success: true,
      meta: {
        page: 1,
        limit: 20,
        total: expect.any(Number),
        totalPages: expect.any(Number),
      },
    });
    const item = (mine.body.data as Array<Record<string, unknown>>).find(
      (complaint) => complaint.id === complaintId,
    );
    expect(item).toMatchObject({
      id: complaintId,
      description,
      status: 'PENDIENTE',
      type: { id: activeType.id, name: activeType.name },
    });
  });

  it('POST /complaints con typeId inactivo o inexistente devuelve 400 con fields o VALIDATION_ERROR', async () => {
    const inactive = await request(server())
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({
        description: `${PREFIX}queja con tipo inactivo`,
        typeId: inactiveTypeId,
      })
      .expect(400);

    expect(inactive.body).toMatchObject({
      success: false,
      message: 'El tipo de queja no existe o está inactivo',
      error: { code: 'VALIDATION_ERROR' },
    });

    const missing = await request(server())
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({
        description: `${PREFIX}queja con tipo inexistente`,
        typeId: '11111111-1111-4111-8111-111111111111',
      })
      .expect(400);

    expect(missing.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('GET /complaints con q=% no devuelve quejas que no contienen el carácter literal', async () => {
    const withoutPercent = await request(server())
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({
        description: `${PREFIX}queja sin simbolo literal`,
        typeId: activeType.id,
      })
      .expect(201);

    const withPercent = await request(server())
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .send({
        description: `${PREFIX}queja con 100% de descuento`,
        typeId: activeType.id,
      })
      .expect(201);

    const res = await request(server())
      .get('/api/v1/complaints')
      .query({ q: '%', limit: 100 })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(200);

    const ids = (res.body.data as Array<{ id: string }>).map(
      (complaint) => complaint.id,
    );
    expect(ids).toContain(withPercent.body.data.id);
    expect(ids).not.toContain(withoutPercent.body.data.id);
  });

  it('GET /complaints como CIUDADANO devuelve 403 y GET /complaints/types devuelve solo activos para cualquier rol', async () => {
    const forbidden = await request(server())
      .get('/api/v1/complaints')
      .set('Authorization', `Bearer ${ciudadanoToken}`)
      .expect(403);

    expect(forbidden.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    for (const token of [ciudadanoToken, supportToken, seToken, adminToken]) {
      const types = await request(server())
        .get('/api/v1/complaints/types')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(types.body).toMatchObject({
        success: true,
        data: expect.any(Array),
      });
      const data = types.body.data as Array<{
        id: string;
        name: string;
        active: boolean;
      }>;
      expect(data.every((type) => type.active === true)).toBe(true);
      expect(data.some((type) => type.id === inactiveTypeId)).toBe(false);
    }

    const adminAll = await request(server())
      .get('/api/v1/complaints/types?includeInactive=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(
      (adminAll.body.data as Array<{ id: string }>).some(
        (type) => type.id === inactiveTypeId,
      ),
    ).toBe(true);
  });

  it('ADMIN crea tipo, lo desactiva, intenta borrarlo con quejas y recibe 409', async () => {
    const typeName = `${TYPE_PREFIX}borrar.${SUFFIX}`;
    const created = await request(server())
      .post('/api/v1/complaints/types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: typeName })
      .expect(201);

    expect(created.body).toMatchObject({
      success: true,
      data: { id: expect.any(String), name: typeName, active: true },
    });
    const typeId = created.body.data.id as string;

    const updated = await request(server())
      .patch(`/api/v1/complaints/types/${typeId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: false })
      .expect(200);

    expect(updated.body).toMatchObject({
      success: true,
      data: { id: typeId, name: typeName, active: false },
    });

    await prisma.complaint.create({
      data: {
        description: `${PREFIX}queja asociada al tipo a borrar`,
        typeId,
        createdById: ciudadanoId,
        status: 'PENDIENTE',
      },
    });

    const conflict = await request(server())
      .delete(`/api/v1/complaints/types/${typeId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);

    expect(conflict.body).toMatchObject({
      success: false,
      message:
        'El tipo tiene quejas asociadas. Desactívalo en lugar de eliminarlo.',
      error: { code: 'CONFLICT' },
    });
  });

  it('GET /complaints/stats como SE solo cuenta sus asignadas', async () => {
    await prisma.complaint.create({
      data: {
        description: `${PREFIX}queja asignada para stats SE`,
        typeId: activeType.id,
        createdById: ciudadanoId,
        assignedToId: seId,
        status: 'PENDIENTE',
      },
    });
    await prisma.complaint.create({
      data: {
        description: `${PREFIX}queja sin asignar para stats SE`,
        typeId: activeType.id,
        createdById: ciudadanoId,
        status: 'EN_PROCESO',
      },
    });

    const whereBase = { deletedAt: null, assignedToId: seId };
    const [total, pendiente, enProceso, realizado, anulada] = await Promise.all(
      [
        prisma.complaint.count({ where: whereBase }),
        prisma.complaint.count({
          where: { ...whereBase, status: 'PENDIENTE' },
        }),
        prisma.complaint.count({
          where: { ...whereBase, status: 'EN_PROCESO' },
        }),
        prisma.complaint.count({
          where: { ...whereBase, status: 'REALIZADO' },
        }),
        prisma.complaint.count({ where: { ...whereBase, status: 'ANULADA' } }),
      ],
    );

    const res = await request(server())
      .get('/api/v1/complaints/stats')
      .set('Authorization', `Bearer ${seToken}`)
      .expect(200);

    expect(res.body).toMatchObject({
      success: true,
      data: {
        total,
        porEstado: {
          PENDIENTE: pendiente,
          EN_PROCESO: enProceso,
          REALIZADO: realizado,
          ANULADA: anulada,
        },
        sinAsignar: expect.any(Number),
        ultimas7Dias: expect.any(Number),
      },
    });
    expect(total).toBeGreaterThanOrEqual(1);
    expect(res.body.data.ultimas7Dias).toBeGreaterThanOrEqual(1);
  });

  it('GET /complaints rechaza filtros inválidos con 400 VALIDATION_ERROR y fields', async () => {
    const res = await request(server())
      .get('/api/v1/complaints')
      .query({
        page: '0',
        limit: '101',
        from: 'no-es-fecha',
        status: 'OTRO',
        sort: 'desconocido',
      })
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(400);

    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR', fields: expect.any(Array) },
    });
    const fields = (res.body.error.fields as Array<{ field: string }>).map(
      (item) => item.field,
    );
    expect(fields).toEqual(
      expect.arrayContaining(['page', 'limit', 'from', 'status', 'sort']),
    );
  });
});
