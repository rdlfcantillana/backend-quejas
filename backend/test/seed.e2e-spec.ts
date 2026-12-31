import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './test-app';
import { PrismaService } from '../src/config/prisma.service';

const SEED_TYPES = [
  'Agua',
  'Alumbrado',
  'Aseo y basura',
  'Otros',
  'Ruidos',
  'Vías y aceras',
];

const SEED_ACCOUNTS = [
  {
    email: 'admin@quejas.local',
    password: 'Admin12345!',
    client: 'admin',
    role: 'ADMIN',
    name: 'Admin',
    lastname: 'Quejas',
    ci: '10000001',
  },
  {
    email: 'soporte@quejas.local',
    password: 'Soporte12345!',
    client: 'admin',
    role: 'SUPPORT',
    name: 'Soporte',
    lastname: 'Quejas',
    ci: '10000002',
  },
  {
    email: 'se@quejas.local',
    password: 'Agente12345!',
    client: 'admin',
    role: 'SE',
    name: 'Agente',
    lastname: 'SE',
    ci: '10000003',
  },
  {
    email: 'ciudadano@quejas.local',
    password: 'Ciudadano12345!',
    client: 'app',
    role: 'CIUDADANO',
    name: 'Ciudadano',
    lastname: 'Demo',
    ci: '12345678',
  },
] as const;

describe('Seed (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('el seed es idempotente: 6 tipos y 4 cuentas demo con los datos exactos', async () => {
    const types = await prisma.complaintType.findMany({
      orderBy: { name: 'asc' },
    });
    expect(types.map((type) => type.name)).toEqual(SEED_TYPES);
    expect(types.every((type) => type.active)).toBe(true);

    const users = await prisma.user.findMany({
      where: { email: { in: SEED_ACCOUNTS.map((account) => account.email) } },
      orderBy: { email: 'asc' },
    });
    expect(users).toHaveLength(4);

    for (const account of SEED_ACCOUNTS) {
      const user = users.find((candidate) => candidate.email === account.email);
      expect(user).toMatchObject({
        email: account.email,
        role: account.role,
        name: account.name,
        lastname: account.lastname,
        ci: account.ci,
        mustChangePassword: false,
        isActive: true,
        deletedAt: null,
      });
    }
  });

  it('login de las 4 cuentas demo funciona con su client correcto', async () => {
    for (const account of SEED_ACCOUNTS) {
      const res = await request(server())
        .post('/api/v1/auth/login')
        .send({
          identifier: account.email,
          password: account.password,
          client: account.client,
        })
        .expect(200);

      expect(res.body).toMatchObject({
        success: true,
        data: {
          accessToken: expect.any(String),
          user: {
            email: account.email,
            role: account.role,
          },
        },
      });
    }
  });
});
