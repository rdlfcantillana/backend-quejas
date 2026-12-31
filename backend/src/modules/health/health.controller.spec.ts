import { HealthController } from './health.controller';
import { PrismaService } from '../../config/prisma.service';

describe('HealthController', () => {
  it('devuelve status ok y database connected cuando SELECT 1 funciona', async () => {
    const queryRaw = jest.fn().mockResolvedValue([{ '1': 1 }]);
    const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
    const controller = new HealthController(prisma);

    const result = await controller.check();

    expect(queryRaw).toHaveBeenCalled();
    expect(result).toMatchObject({
      status: 'ok',
      database: 'connected',
    });
    expect(typeof result.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });

  it('devuelve status error y database disconnected cuando la consulta falla', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockRejectedValue(new Error('database down')),
    } as unknown as PrismaService;
    const controller = new HealthController(prisma);

    const result = await controller.check();

    expect(result).toMatchObject({
      status: 'error',
      database: 'disconnected',
    });
    expect(typeof result.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });
});
