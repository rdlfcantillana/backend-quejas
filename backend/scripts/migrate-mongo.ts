import 'dotenv/config';
import { randomUUID } from 'crypto';
import { Db, MongoClient } from 'mongodb';
import { PrismaClient } from '../generated/client';
import { createPrismaAdapter } from '../src/config/prisma-adapter';
import {
  Counter,
  MigrationReport,
  OldComplaintDoc,
  mapComplaintCreateInput,
  normalizeCi,
  normalizeEmail,
  pickRole,
  toIdString,
  toText,
} from './migrate-mongo.mappers';

interface OldUserDoc {
  _id: unknown;
  name?: unknown;
  lastname?: unknown;
  ci?: unknown;
  email?: unknown;
  password?: unknown;
  createdAt?: unknown;
}

interface OldUserRoleDoc {
  user_id?: unknown;
  role_id?: unknown;
}

interface OldRoleDoc {
  _id: unknown;
  name?: unknown;
}

interface OldTypeDoc {
  _id: unknown;
  name?: unknown;
}

interface OldStatusDoc {
  _id: unknown;
  name?: unknown;
}

interface OldResponseDoc {
  _id?: unknown;
  complaint_id?: unknown;
  response?: unknown;
  createdBy?: unknown;
  createdAt?: unknown;
}

interface OldNotificationDoc {
  _id?: unknown;
  user_id?: unknown;
  complaint_id?: unknown;
  message?: unknown;
  read?: unknown;
  createdAt?: unknown;
}

export interface MigrateMongoOptions {
  mongoUri?: string;
  databaseUrl?: string;
  dryRun?: boolean;
}

function emptyCounter(): Counter {
  return { created: 0, skipped: 0 };
}

function parseDate(value: unknown): Date | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return undefined;
}

async function readAll<T>(db: Db, collection: string): Promise<T[]> {
  const docs = await db.collection(collection).find({}).toArray();
  return docs as unknown as T[];
}

async function readCollection<T>(
  db: Db,
  primary: string,
  legacyAlias?: string,
): Promise<T[]> {
  const docs = await readAll<T>(db, primary);
  if (docs.length === 0 && legacyAlias) {
    return readAll<T>(db, legacyAlias);
  }
  return docs;
}

export async function migrateMongo(
  options: MigrateMongoOptions = {},
): Promise<MigrationReport> {
  const mongoUri = options.mongoUri ?? process.env.MONGO_URI;
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;

  if (!mongoUri) {
    throw new Error(
      'MONGO_URI no está definida. Define la conexión a MongoDB antes de migrar.',
    );
  }
  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL no está definida. Define la conexión a MySQL antes de migrar.',
    );
  }

  const dryRun = options.dryRun ?? false;
  const report: MigrationReport = {
    dryRun,
    users: emptyCounter(),
    complaintTypes: emptyCounter(),
    complaints: emptyCounter(),
    responses: emptyCounter(),
    notifications: emptyCounter(),
  };

  const mongoClient = new MongoClient(mongoUri);
  const prisma = new PrismaClient({
    adapter: createPrismaAdapter(databaseUrl),
  });

  try {
    await mongoClient.connect();
    const db = mongoClient.db();

    const [
      usersDocs,
      userRolesDocs,
      rolesDocs,
      typesDocs,
      statusesDocs,
      complaintsDocs,
      responsesDocs,
      notificationsDocs,
    ] = await Promise.all([
      readAll<OldUserDoc>(db, 'users'),
      readCollection<OldUserRoleDoc>(db, 'user_roles', 'userroles'),
      readAll<OldRoleDoc>(db, 'roles'),
      readCollection<OldTypeDoc>(db, 'complaint_types', 'types'),
      readAll<OldStatusDoc>(db, 'statuses'),
      readAll<OldComplaintDoc>(db, 'complaints'),
      readAll<OldResponseDoc>(db, 'responses'),
      readAll<OldNotificationDoc>(db, 'notifications'),
    ]);

    const roleNameById = new Map<string, string>();
    for (const role of rolesDocs) {
      const roleId = toIdString(role._id);
      if (roleId) roleNameById.set(roleId, toText(role.name));
    }

    const roleNamesByUserId = new Map<string, string[]>();
    for (const link of userRolesDocs) {
      const userId = toIdString(link.user_id);
      const roleId = toIdString(link.role_id);
      if (!userId || !roleId) continue;
      const roleName = roleNameById.get(roleId);
      if (!roleName) continue;
      const current = roleNamesByUserId.get(userId) ?? [];
      current.push(roleName);
      roleNamesByUserId.set(userId, current);
    }

    const statusNameByOldId = new Map<string, string>();
    for (const status of statusesDocs) {
      const statusId = toIdString(status._id);
      if (statusId) statusNameByOldId.set(statusId, toText(status.name));
    }

    // Usuarios: idempotente por email o cédula normalizados.
    const userIdByOldId = new Map<string, string>();
    const plannedUserByKey = new Map<string, string>();
    for (const doc of usersDocs) {
      const oldId = toIdString(doc._id) ?? '';
      const email = normalizeEmail(doc.email);
      const ci = normalizeCi(doc.ci);
      const emailKey = `email:${email}`;
      const ciKey = `ci:${ci}`;

      const planned =
        plannedUserByKey.get(emailKey) ?? plannedUserByKey.get(ciKey);
      if (planned) {
        userIdByOldId.set(oldId, planned);
        report.users.skipped += 1;
        continue;
      }

      const existing = await prisma.user.findFirst({
        where: { OR: [{ email }, { ci }] },
        select: { id: true },
      });

      if (existing) {
        userIdByOldId.set(oldId, existing.id);
        plannedUserByKey.set(emailKey, existing.id);
        plannedUserByKey.set(ciKey, existing.id);
        report.users.skipped += 1;
        continue;
      }

      const createdAt = parseDate(doc.createdAt);
      let newId: string;
      if (dryRun) {
        newId = randomUUID();
      } else {
        const created = await prisma.user.create({
          data: {
            name: toText(doc.name),
            lastname: toText(doc.lastname),
            ci,
            email,
            passwordHash: toText(doc.password),
            role: pickRole(roleNamesByUserId.get(oldId) ?? []),
            mustChangePassword: false,
            isActive: true,
            ...(createdAt ? { createdAt } : {}),
          },
          select: { id: true },
        });
        newId = created.id;
      }

      userIdByOldId.set(oldId, newId);
      plannedUserByKey.set(emailKey, newId);
      plannedUserByKey.set(ciKey, newId);
      report.users.created += 1;
    }

    // Tipos de queja: idempotente por nombre.
    const typeIdByOldId = new Map<string, string>();
    const plannedTypeByName = new Map<string, string>();
    for (const doc of typesDocs) {
      const oldId = toIdString(doc._id) ?? '';
      const name = toText(doc.name).trim();

      const planned = plannedTypeByName.get(name);
      if (planned) {
        typeIdByOldId.set(oldId, planned);
        report.complaintTypes.skipped += 1;
        continue;
      }

      const existing = await prisma.complaintType.findUnique({
        where: { name },
        select: { id: true },
      });

      if (existing) {
        typeIdByOldId.set(oldId, existing.id);
        plannedTypeByName.set(name, existing.id);
        report.complaintTypes.skipped += 1;
        continue;
      }

      let newId: string;
      if (dryRun) {
        newId = randomUUID();
      } else {
        const created = await prisma.complaintType.create({
          data: { name, active: true },
          select: { id: true },
        });
        newId = created.id;
      }

      typeIdByOldId.set(oldId, newId);
      plannedTypeByName.set(name, newId);
      report.complaintTypes.created += 1;
    }

    // Quejas: idempotente por creador + descripción + createdAt.
    const complaintIdByOldId = new Map<string, string>();
    const plannedComplaintByKey = new Map<string, string>();
    const refs = { userIdByOldId, typeIdByOldId, statusNameByOldId };
    for (const doc of complaintsDocs) {
      const oldId = toIdString(doc._id) ?? '';
      const input = mapComplaintCreateInput(doc, refs);
      if (!input) {
        report.complaints.skipped += 1;
        continue;
      }

      const key = [
        input.createdById,
        input.description,
        input.createdAt.toISOString(),
      ].join('\u0000');
      const planned = plannedComplaintByKey.get(key);
      if (planned) {
        complaintIdByOldId.set(oldId, planned);
        report.complaints.skipped += 1;
        continue;
      }

      const existing = await prisma.complaint.findFirst({
        where: {
          createdById: input.createdById,
          description: input.description,
          createdAt: input.createdAt,
        },
        select: { id: true },
      });

      if (existing) {
        complaintIdByOldId.set(oldId, existing.id);
        plannedComplaintByKey.set(key, existing.id);
        report.complaints.skipped += 1;
        continue;
      }

      let newId: string;
      if (dryRun) {
        newId = randomUUID();
      } else {
        const created = await prisma.complaint.create({
          data: input,
          select: { id: true },
        });
        newId = created.id;
      }

      complaintIdByOldId.set(oldId, newId);
      plannedComplaintByKey.set(key, newId);
      report.complaints.created += 1;
    }

    // Respuestas: se omiten si la queja o el autor no están mapeados.
    const plannedResponseKeys = new Set<string>();
    for (const doc of responsesDocs) {
      const oldComplaintId = toIdString(doc.complaint_id);
      const oldCreatorId = toIdString(doc.createdBy);
      const complaintId = oldComplaintId
        ? complaintIdByOldId.get(oldComplaintId)
        : undefined;
      const createdById = oldCreatorId
        ? userIdByOldId.get(oldCreatorId)
        : undefined;

      if (!complaintId || !createdById) {
        report.responses.skipped += 1;
        continue;
      }

      const createdAt = parseDate(doc.createdAt) ?? new Date();
      const key = `${complaintId}\u0000${createdAt.toISOString()}`;
      if (plannedResponseKeys.has(key)) {
        report.responses.skipped += 1;
        continue;
      }

      const existing = await prisma.complaintResponse.findFirst({
        where: { complaintId, createdAt },
        select: { id: true },
      });
      if (existing) {
        plannedResponseKeys.add(key);
        report.responses.skipped += 1;
        continue;
      }

      if (!dryRun) {
        await prisma.complaintResponse.create({
          data: {
            complaintId,
            response: toText(doc.response),
            createdById,
            createdAt,
          },
        });
      }

      plannedResponseKeys.add(key);
      report.responses.created += 1;
    }

    // Notificaciones: se omiten si el usuario o la queja no están mapeados.
    const plannedNotificationKeys = new Set<string>();
    for (const doc of notificationsDocs) {
      const oldUserId = toIdString(doc.user_id);
      const oldComplaintId = toIdString(doc.complaint_id);
      const userId = oldUserId ? userIdByOldId.get(oldUserId) : undefined;
      const complaintId = oldComplaintId
        ? complaintIdByOldId.get(oldComplaintId)
        : undefined;

      if (!userId || !complaintId) {
        report.notifications.skipped += 1;
        continue;
      }

      const createdAt = parseDate(doc.createdAt) ?? new Date();
      const message = toText(doc.message);
      const key = [userId, createdAt.toISOString(), message].join('\u0000');
      if (plannedNotificationKeys.has(key)) {
        report.notifications.skipped += 1;
        continue;
      }

      const existing = await prisma.notification.findFirst({
        where: { userId, createdAt, message },
        select: { id: true },
      });
      if (existing) {
        plannedNotificationKeys.add(key);
        report.notifications.skipped += 1;
        continue;
      }

      if (!dryRun) {
        await prisma.notification.create({
          data: {
            userId,
            complaintId,
            message,
            read: Boolean(doc.read),
            createdAt,
          },
        });
      }

      plannedNotificationKeys.add(key);
      report.notifications.created += 1;
    }

    return report;
  } finally {
    await mongoClient.close().catch(() => undefined);
    await prisma.$disconnect().catch(() => undefined);
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const report = await migrateMongo({ dryRun });
  console.log(JSON.stringify(report, null, 2));
}

if (require.main === module) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
  });
}
