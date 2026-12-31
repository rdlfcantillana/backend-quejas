import { PrismaClient } from '../generated/client';
import { createPrismaAdapter } from '../src/config/prisma-adapter';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient({ adapter: createPrismaAdapter() });

const complaintTypes = [
  'Alumbrado',
  'Aseo y basura',
  'Vías y aceras',
  'Agua',
  'Ruidos',
  'Otros',
];

const accounts = [
  {
    email: 'admin@quejas.local',
    password: 'Admin12345!',
    role: 'ADMIN' as const,
    name: 'Admin',
    lastname: 'Quejas',
    ci: '10000001',
  },
  {
    email: 'soporte@quejas.local',
    password: 'Soporte12345!',
    role: 'SUPPORT' as const,
    name: 'Soporte',
    lastname: 'Quejas',
    ci: '10000002',
  },
  {
    email: 'se@quejas.local',
    password: 'Agente12345!',
    role: 'SE' as const,
    name: 'Agente',
    lastname: 'SE',
    ci: '10000003',
  },
  {
    email: 'ciudadano@quejas.local',
    password: 'Ciudadano12345!',
    role: 'CIUDADANO' as const,
    name: 'Ciudadano',
    lastname: 'Demo',
    ci: '12345678',
  },
];

async function main() {
  for (const name of complaintTypes) {
    await prisma.complaintType.upsert({
      where: { name },
      update: {},
      create: { name, active: true },
    });
  }

  for (const account of accounts) {
    const passwordHash = await bcrypt.hash(account.password, 12);
    await prisma.user.upsert({
      where: { email: account.email },
      update: {},
      create: {
        email: account.email,
        passwordHash,
        role: account.role,
        name: account.name,
        lastname: account.lastname,
        ci: account.ci,
        mustChangePassword: false,
      },
    });
  }

  console.log('Seed completado: tipos de queja y cuentas demo listos');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
