import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import {
  maskHost,
  resolveEmailConfig,
  type EmailRuntimeConfig,
} from './email.config';
import {
  SMTP_TIMEOUT_MS,
  translateSmtpError,
  withTimeout,
} from './email.errors';
import { renderEmailHtml } from './email.template';

const NOT_CONFIGURED_LOG =
  'Los correos no se enviarán: configura SMTP_HOST (y SMTP_USER/SMTP_PASS si tu servidor los exige)';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: Transporter | null = null;
  private transporterKey: string | null = null;

  constructor() {
    const config = resolveEmailConfig();

    if (config.configured) {
      this.logger.log(
        `SMTP configurado (${maskHost(config.host)}:${config.port}) — las credenciales se validan al enviar el primer correo`,
      );
      return;
    }

    if (process.env.NODE_ENV === 'production') {
      this.logger.error(NOT_CONFIGURED_LOG);
      return;
    }

    this.logger.warn(NOT_CONFIGURED_LOG);
  }

  isConfigured(): boolean {
    return resolveEmailConfig().configured;
  }

  /**
   * Código de 6 dígitos para recuperar la contraseña. Caduca en 10 minutos y
   * solo puede usarse una vez. Nunca lanza: los errores de entrega se
   * registran en el log y se devuelve `false`.
   */
  async sendPasswordResetCode(
    to: string,
    code: string,
    ttlMinutes = 10,
    orgName?: string,
  ): Promise<boolean> {
    const body = [
      'Hola,',
      '',
      `Tu código de recuperación es: ${code}`,
      '',
      `El código caduca en ${ttlMinutes} minutos y solo puede usarse una vez.`,
      'Si no solicitaste restablecer tu contraseña, ignora este mensaje: tu cuenta sigue segura.',
      '',
      orgName?.trim() ? orgName.trim() : 'Línea de Quejas',
    ].join('\n');
    const prefix = orgName?.trim() ? `[${orgName.trim()}] ` : '';

    return this.send(to, `${prefix}Tu código de recuperación`, body);
  }

  async send(to: string, subject: string, body: string): Promise<boolean> {
    const config = resolveEmailConfig();
    const transporter = this.getTransporter(config);

    if (!transporter) return false;

    try {
      await withTimeout(
        transporter.sendMail({
          from: this.formatFrom(config),
          to,
          subject,
          text: body,
          html: renderEmailHtml({ subject, text: body }),
        }),
        SMTP_TIMEOUT_MS,
      );
      this.logger.log('Correo aceptado por SMTP');
      return true;
    } catch (error) {
      const failure = translateSmtpError(error);
      this.logger.error(`Envío de correo fallido (${failure.code})`);
      return false;
    }
  }

  private formatFrom(
    config: EmailRuntimeConfig,
  ): string | { name: string; address: string } {
    if (config.from.includes('<')) return config.from;
    return { name: config.fromName, address: config.from };
  }

  private getTransporter(config: EmailRuntimeConfig): Transporter | null {
    if (!config.configured || !config.host) {
      return null;
    }

    const key = [
      config.host,
      config.port,
      config.secure,
      config.user ?? '',
      config.pass ? 'with-pass' : 'no-pass',
    ].join('|');
    if (this.transporter && this.transporterKey === key) {
      return this.transporter;
    }

    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port ?? 587,
      secure: config.secure,
      ...(config.user && config.pass
        ? { auth: { user: config.user, pass: config.pass } }
        : {}),
    });
    this.transporterKey = key;
    return this.transporter;
  }
}
