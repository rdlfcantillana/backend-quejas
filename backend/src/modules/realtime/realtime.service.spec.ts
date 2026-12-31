import { Logger } from '@nestjs/common';
import type { Server } from 'socket.io';
import { RealtimeService } from './realtime.service';

function makeServer() {
  const rooms: string[] = [];
  const target: {
    to: jest.Mock;
    emit: jest.Mock;
  } = {
    to: jest.fn(),
    emit: jest.fn(),
  };
  target.to.mockImplementation((room: string) => {
    rooms.push(room);
    return target;
  });
  const server = {
    to: jest.fn((room: string) => {
      rooms.push(room);
      return target;
    }),
  } as unknown as Server;
  return { server, rooms, emit: target.emit };
}

describe('RealtimeService', () => {
  let service: RealtimeService;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    service = new RealtimeService();
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('no lanza ni emite cuando el servidor socket no está inicializado', () => {
    expect(() =>
      service.emitToStaff('complaint.updated', {
        complaintId: 'c1',
        status: 'EN_PROCESO',
      }),
    ).not.toThrow();
    expect(() =>
      service.emitToUser('u1', 'notification.created', {
        notification: {
          id: 'n1',
          complaintId: 'c1',
          message: 'Mensaje',
          createdAt: new Date(),
        },
      }),
    ).not.toThrow();
    expect(() =>
      service.emitToUsers(['u1', 'u2'], 'complaint.updated', {
        complaintId: 'c1',
      }),
    ).not.toThrow();
    expect(warnSpy).toHaveBeenCalled();
  });

  it('emitToStaff emite el sobre { event, at, ...payload } a la room staff', () => {
    const { server, rooms, emit } = makeServer();
    service.attachServer(server);

    service.emitToStaff('complaint.updated', {
      complaintId: 'c1',
      status: 'EN_PROCESO',
    });

    expect(rooms).toEqual(['staff']);
    expect(emit).toHaveBeenCalledWith('complaint.updated', {
      event: 'complaint.updated',
      at: expect.any(String),
      complaintId: 'c1',
      status: 'EN_PROCESO',
    });
    const envelope = emit.mock.calls[0][1] as { at: string };
    expect(Number.isNaN(Date.parse(envelope.at))).toBe(false);
  });

  it('emitToUser emite a user:<id>', () => {
    const { server, rooms, emit } = makeServer();
    service.attachServer(server);

    service.emitToUser('u1', 'complaint-type.changed', {
      typeId: 't1',
      action: 'created',
    });

    expect(rooms).toEqual(['user:u1']);
    expect(emit).toHaveBeenCalledWith('complaint-type.changed', {
      event: 'complaint-type.changed',
      at: expect.any(String),
      typeId: 't1',
      action: 'created',
    });
  });

  it('emitToUsers deduplica ids y emite a las rooms de cada usuario', () => {
    const { server, rooms, emit } = makeServer();
    service.attachServer(server);

    service.emitToUsers(
      ['u1', 'u2', 'u1', null, undefined],
      'complaint.updated',
      { complaintId: 'c1' },
    );

    expect(rooms).toEqual(['user:u1', 'user:u2']);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith('complaint.updated', {
      event: 'complaint.updated',
      at: expect.any(String),
      complaintId: 'c1',
    });
  });

  it('no emite si la lista de usuarios está vacía o sin ids', () => {
    const { server, rooms, emit } = makeServer();
    service.attachServer(server);

    service.emitToUsers([null, undefined], 'complaint.updated', {
      complaintId: 'c1',
    });
    service.emitToUser('', 'complaint.updated', { complaintId: 'c1' });

    expect(rooms).toEqual([]);
    expect(emit).not.toHaveBeenCalled();
  });

  it('captura errores del servidor y solo registra warning', () => {
    const { server, emit } = makeServer();
    emit.mockImplementation(() => {
      throw new Error('fallo de socket');
    });
    service.attachServer(server);

    expect(() =>
      service.emitToStaff('complaint.updated', { complaintId: 'c1' }),
    ).not.toThrow();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('fallo de socket'),
    );
  });
});
