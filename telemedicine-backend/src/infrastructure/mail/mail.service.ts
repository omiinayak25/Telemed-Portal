import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

/**
 * Transactional email. Uses SMTP (nodemailer) when real MAIL_* credentials are
 * configured; otherwise falls back to a "dev" transport that logs the message
 * so local flows (email verification, password reset) work end-to-end without
 * a mail server.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger('MailService');
  private transporter: nodemailer.Transporter | null = null;
  private readonly enabled: boolean;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('MAIL_HOST');
    const user = this.config.get<string>('MAIL_USER');
    const pass = this.config.get<string>('MAIL_PASSWORD');
    this.from =
      this.config.get<string>('MAIL_FROM') ??
      'MediConnect <no-reply@telemedicine.local>';

    // Treat placeholder values (containing "your") as "not configured".
    this.enabled =
      !!host &&
      !!user &&
      !!pass &&
      !user.includes('your') &&
      !pass.includes('your');

    if (this.enabled) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(this.config.get<string>('MAIL_PORT') ?? 587),
        secure: false,
        auth: { user, pass },
      });
    } else {
      this.logger.warn(
        'MAIL_* not configured — running in dev mode; emails will be logged, not sent.',
      );
    }
  }

  async send(to: string, subject: string, html: string): Promise<void> {
    if (this.enabled && this.transporter) {
      await this.transporter.sendMail({ from: this.from, to, subject, html });
      return;
    }
    this.logger.log(
      JSON.stringify({
        event: 'email.dev',
        to,
        subject,
        preview: stripHtml(html),
      }),
    );
  }

  sendVerificationEmail(to: string, link: string): Promise<void> {
    return this.send(
      to,
      'Verify your MediConnect email',
      `<p>Welcome to MediConnect.</p><p>Verify your email by visiting: <a href="${link}">${link}</a></p>`,
    );
  }

  sendPasswordResetEmail(to: string, link: string): Promise<void> {
    return this.send(
      to,
      'Reset your MediConnect password',
      `<p>We received a request to reset your password.</p><p>Reset it here: <a href="${link}">${link}</a></p><p>If you did not request this, ignore this email.</p>`,
    );
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}
