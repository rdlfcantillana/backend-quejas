import { resolveEmailConfig } from './email.config';

describe('resolveEmailConfig', () => {
  it('marca configured solo con host, user y pass', () => {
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

  it('usa MAIL_FROM o el remitente por defecto no-reply@quejas.local', () => {
    expect(resolveEmailConfig({}).from).toBe('no-reply@quejas.local');
    expect(resolveEmailConfig({ MAIL_FROM: 'soporte@quejas.local' }).from).toBe(
      'soporte@quejas.local',
    );
  });
});
