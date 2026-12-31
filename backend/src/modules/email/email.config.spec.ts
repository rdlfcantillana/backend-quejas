import { resolveEmailConfig } from './email.config';

describe('resolveEmailConfig', () => {
  it('marca configured con host solo (sin auth) o con host y credenciales completas', () => {
    expect(resolveEmailConfig({ SMTP_HOST: 'mailpit' }).configured).toBe(true);
    expect(
      resolveEmailConfig({ SMTP_HOST: 'mailpit', SMTP_SECURE: 'false' })
        .configured,
    ).toBe(true);
    expect(
      resolveEmailConfig({ SMTP_HOST: 'smtp.quejas.local', SMTP_USER: 'u' })
        .configured,
    ).toBe(false);
    expect(
      resolveEmailConfig({ SMTP_HOST: 'smtp.quejas.local', SMTP_PASS: 'p' })
        .configured,
    ).toBe(false);
    expect(
      resolveEmailConfig({ SMTP_USER: 'u', SMTP_PASS: 'p' }).configured,
    ).toBe(false);
    expect(
      resolveEmailConfig({
        SMTP_HOST: 'smtp.quejas.local',
        SMTP_USER: 'u',
        SMTP_PASS: 'p',
      }).configured,
    ).toBe(true);
  });

  it('mantiene secure a partir de SMTP_SECURE', () => {
    expect(resolveEmailConfig({ SMTP_HOST: 'mailpit' }).secure).toBe(false);
    expect(
      resolveEmailConfig({
        SMTP_HOST: 'smtp.quejas.local',
        SMTP_SECURE: 'true',
      }).secure,
    ).toBe(true);
  });

  it('usa MAIL_FROM o el remitente por defecto no-reply@quejas.local', () => {
    expect(resolveEmailConfig({}).from).toBe('no-reply@quejas.local');
    expect(resolveEmailConfig({ MAIL_FROM: 'soporte@quejas.local' }).from).toBe(
      'soporte@quejas.local',
    );
  });
});
