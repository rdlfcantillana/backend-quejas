import { PasswordResetCleanupService } from './password-reset-cleanup.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-30T05:00:00.000Z');
const ago = (days: number) => new Date(NOW.getTime() - days * DAY_MS);

type DateCond = { lt?: Date };
type Row = {
  id: string;
  userId: string;
  consumedAt: Date | null;
  codeExpiresAt: Date;
};

function matches(row: Row, where: Record<string, unknown>): boolean {
  const or = where.OR as Array<Record<string, unknown>> | undefined;
  if (or) return or.some((clause) => matches(row, clause));

  return Object.entries(where).every(([key, cond]) => {
    const value = (row as unknown as Record<string, unknown>)[key] ?? null;
    if (cond === null) return value === null;
    if (cond && typeof cond === 'object' && 'lt' in (cond as DateCond)) {
      const cutoff = (cond as DateCond).lt;
      return value instanceof Date && cutoff instanceof Date
        ? value.getTime() < cutoff.getTime()
        : false;
    }
    return value === cond;
  });
}

describe('PasswordResetCleanupService', () => {
  it('borra resets no consumidos expirados hace más de 7 días y consumidos hace más de 30 días', async () => {
    const rows: Row[] = [
      {
        id: 'unused-8d',
        userId: 'u1',
        consumedAt: null,
        codeExpiresAt: ago(8),
      },
      {
        id: 'unused-6d',
        userId: 'u1',
        consumedAt: null,
        codeExpiresAt: ago(6),
      },
      {
        id: 'used-31d',
        userId: 'u2',
        consumedAt: ago(31),
        codeExpiresAt: new Date(0),
      },
      {
        id: 'used-29d',
        userId: 'u2',
        consumedAt: ago(29),
        codeExpiresAt: new Date(0),
      },
    ];

    const prisma = {
      passwordReset: {
        deleteMany: jest.fn(({ where }: { where: Record<string, unknown> }) => {
          const keep = rows.filter((row) => !matches(row, where));
          const count = rows.length - keep.length;
          rows.length = 0;
          rows.push(...keep);
          return Promise.resolve({ count });
        }),
      },
    } as unknown as ConstructorParameters<
      typeof PasswordResetCleanupService
    >[0];

    const service = new PasswordResetCleanupService(prisma);
    const deleted = await service.cleanup(NOW);

    expect(deleted).toBe(2);
    expect(rows.map((row) => row.id)).toEqual(['unused-6d', 'used-29d']);
  });
});
