import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { isProduction } from './config.js';

export type MailMessage = { to: string; subject: string; text: string; html?: string };

/** Port for sending mail. Callers depend on this, not on nodemailer. */
export interface Mailer {
  /** False when no real transport is configured; callers decide how to degrade. */
  readonly configured: boolean;
  send(message: MailMessage): Promise<void>;
  /** Connect and sign in to the mail server without sending anything. Rejects when that fails. */
  verify(): Promise<void>;
}

class SmtpMailer implements Mailer {
  readonly configured = true;
  constructor(private readonly transport: Transporter, private readonly from: string) {}
  async send(message: MailMessage): Promise<void> { await this.transport.sendMail({ from: this.from, ...message }); }
  async verify(): Promise<void> { await this.transport.verify(); }
}

/** Used when SMTP is not configured: logs in development, refuses in production. */
class LogMailer implements Mailer {
  readonly configured = false;
  async verify(): Promise<void> { if (isProduction) throw new Error('SMTP_HOST and MAIL_FROM are required'); }
  async send(message: MailMessage): Promise<void> {
    if (isProduction) throw new Error('SMTP_HOST and MAIL_FROM are required');
    console.info(`Mail to ${message.to}: ${message.subject}\n${message.text}`);
  }
}

export function createMailer(env: NodeJS.ProcessEnv = process.env): Mailer {
  if (!env.SMTP_HOST || !env.MAIL_FROM) return new LogMailer();
  const transport = nodemailer.createTransport({ host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), secure: env.SMTP_SECURE === 'true', auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000 });
  return new SmtpMailer(transport, env.MAIL_FROM);
}

/**
 * Check the mail settings once at startup and say loudly if they are wrong. It never stops the app:
 * a provider outage at boot is temporary and the outbox retries, while wrong credentials stay wrong until someone reads this line.
 */
export async function checkMailer(mailer: Mailer, log: Pick<Console, 'info' | 'error'> = console): Promise<boolean> {
  if (!mailer.configured) { log.info('Mail: SMTP is not configured, mail is only written to the log (development).'); return false; }
  try { await mailer.verify(); log.info('Mail: SMTP connection and sign-in succeeded.'); return true; }
  catch (error) { log.error(`Mail: SMTP check FAILED, verification, reset and invitation mail will not be delivered until this is fixed: ${(error as Error).message}`); return false; }
}
