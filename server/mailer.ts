import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { isProduction } from './config.js';

export type MailMessage = { to: string; subject: string; text: string; html?: string };

/** Port for sending mail. Callers depend on this, not on nodemailer. */
export interface Mailer {
  /** False when no real transport is configured; callers decide how to degrade. */
  readonly configured: boolean;
  send(message: MailMessage): Promise<void>;
}

class SmtpMailer implements Mailer {
  readonly configured = true;
  constructor(private readonly transport: Transporter, private readonly from: string) {}
  async send(message: MailMessage): Promise<void> { await this.transport.sendMail({ from: this.from, ...message }); }
}

/** Used when SMTP is not configured: logs in development, refuses in production. */
class LogMailer implements Mailer {
  readonly configured = false;
  async send(message: MailMessage): Promise<void> {
    if (isProduction) throw new Error('SMTP_HOST and MAIL_FROM are required');
    console.info(`Mail to ${message.to}: ${message.subject}\n${message.text}`);
  }
}

export function createMailer(env: NodeJS.ProcessEnv = process.env): Mailer {
  if (!env.SMTP_HOST || !env.MAIL_FROM) return new LogMailer();
  const transport = nodemailer.createTransport({ host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), secure: env.SMTP_SECURE === 'true', auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined });
  return new SmtpMailer(transport, env.MAIL_FROM);
}
