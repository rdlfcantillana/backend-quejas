import { EmailService } from './email.service';

describe('EmailService', () => {
  let service: EmailService;
  let sendSpy: jest.SpyInstance;

  beforeEach(() => {
    service = new EmailService();
    sendSpy = jest.spyOn(service, 'send').mockResolvedValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sendPasswordResetCode antepone [orgName] al asunto cuando hay nombre', async () => {
    await service.sendPasswordResetCode(
      'ana@example.com',
      '123456',
      10,
      'Municipalidad de Prueba',
    );

    expect(sendSpy).toHaveBeenCalledWith(
      'ana@example.com',
      '[Municipalidad de Prueba] Tu código de recuperación',
      expect.stringContaining('Tu código de recuperación es: 123456'),
    );
    expect(sendSpy).toHaveBeenCalledWith(
      'ana@example.com',
      expect.any(String),
      expect.stringContaining('Municipalidad de Prueba'),
    );
  });

  it('sendPasswordResetCode usa asunto sin prefijo si orgName está vacío o ausente', async () => {
    await service.sendPasswordResetCode('ana@example.com', '123456', 10);
    expect(sendSpy).toHaveBeenLastCalledWith(
      'ana@example.com',
      'Tu código de recuperación',
      expect.stringContaining('Línea de Quejas'),
    );

    await service.sendPasswordResetCode('ana@example.com', '123456', 10, '   ');
    expect(sendSpy).toHaveBeenLastCalledWith(
      'ana@example.com',
      'Tu código de recuperación',
      expect.any(String),
    );
  });
});
