import type { IncomingMessage, ServerResponse } from 'node:http';
import { emailVerificationRequired } from './config.js';

export type Account = { id: string; email: string; name: string; lab: string; language: 'vi' | 'en'; username?: string | null; emailVerified?: boolean };
/** Sensitive actions (invite people, create a business) need a verified email, unless the dev switch in config.ts turned it off. */
export const unverifiedEmail = (account: { emailVerified?: boolean }): { error: string; code: 'email_unverified' } | null =>
  account.emailVerified || !emailVerificationRequired ? null : { error: 'Hãy xác minh email trước khi thực hiện thao tác này.', code: 'email_unverified' };
export type Role = 'owner' | 'editor' | 'viewer';
export type HttpError = Error & { status?: number };

const maxJson = 5 * 1024 * 1024;

export function send(res: ServerResponse, status: number, value: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(value));
}
export function cookies(req: IncomingMessage): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0) result[part.slice(0, index).trim()] = part.slice(index + 1).trim();
  }
  return result;
}
export async function body(req: IncomingMessage, limit = maxJson): Promise<Buffer> {
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > limit) throw Object.assign(new Error('Payload too large'), { status: 413 }); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
export async function jsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  try {
    const parsed: unknown = JSON.parse((await body(req)).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid object');
    return parsed as Record<string, unknown>;
  } catch (error) {
    if ((error as HttpError).status === 413) throw error;
    throw Object.assign(new Error('Invalid JSON'), { status: 400 });
  }
}
