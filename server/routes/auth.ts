import { randomBytes, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { EMAIL_RE, USERNAME_RE } from '../patterns.js';
import { jsonBody, send, type Account } from '../http.js';
import { emailVerificationRequired } from '../config.js';
import { deviceName } from '../device.js';
import { hash, hashPassword, validPassword, verifyPassword } from '../security.js';
import { route, type AccountCtx, type PublicCtx, type Route, type Deps } from './route.js';

const resetTtlSeconds = 60 * 60;
const verifyTtlSeconds = 24 * 60 * 60;
const resendIntervalSeconds = 60;

export async function startSession(req: IncomingMessage, res: ServerResponse, deps: Deps, account: Account, remember: boolean): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const age = remember ? 30 * 86400 : 86400;
  await deps.repos.users.createSession(hash(token), account.id, age, deviceName(req.headers['user-agent']));
  const secure = deps.isProduction ? '; Secure' : '';
  send(res, 200, { user: { id: account.id, email: account.email, username: account.username ?? null, name: account.name, lab: account.lab, language: account.language || 'vi', emailVerified: !!account.emailVerified, ...(emailVerificationRequired ? {} : { emailVerificationRequired: false }) } }, { 'set-cookie': `memory_session=${token}; HttpOnly; SameSite=Lax; Path=/api${remember ? `; Max-Age=${age}` : ''}${secure}` });
}

/** Issue a fresh token and queue the mail with it. The sweeper retries failures, so sign-up and resend do not depend on SMTP being up. */
async function issueAndSendVerification(deps: Deps, userId: string, minIntervalSeconds: number): Promise<'created' | 'too_soon' | 'already_verified'> {
  const token = randomBytes(32).toString('base64url');
  const link = `${deps.appOrigin}/verify-email.html?token=${encodeURIComponent(token)}`;
  const issued = await deps.repos.users.issueVerification(userId, hash(token), verifyTtlSeconds, minIntervalSeconds, link);
  if (issued === 'created') deps.kickMail();
  return issued;
}

async function register({ req, res, deps }: PublicCtx): Promise<void> {
  if (deps.limiter.limited(req, 'register')) return send(res, 429, { error: 'Too many attempts' });
  const input = await jsonBody(req);
  const email = String(input.email || '').trim().toLowerCase();
  const pass = String(input.password || '');
  const username = String(input.username || '').trim().toLowerCase() || null;
  if (username && !USERNAME_RE.test(username)) return send(res, 400, { error: 'Tên đăng nhập gồm 3 đến 30 ký tự: chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.' });
  // The display name is the username. Without a username (older clients) the sent name is kept.
  const name = username ?? String(input.name || '').trim();
  if (!EMAIL_RE.test(email) || !name || pass.length < 12 || pass.length > 256) return send(res, 400, { error: 'Name, email and password of at least 12 characters required' });
  // The language the sign-up page was shown in; older clients do not send it.
  const language = input.language === 'en' ? 'en' : 'vi';
  const id = randomUUID(), stored = await hashPassword(pass);
  const created = await deps.repos.users.create({ id, email, username, name, language, salt: stored.salt, hash: stored.hash, algo: stored.algo });
  if (created === 'duplicate') return send(res, 409, { error: 'Email already registered' });
  if (created === 'duplicate_username') return send(res, 409, { error: 'Tên đăng nhập đã được sử dụng.' });
  await issueAndSendVerification(deps, id, 0);
  return startSession(req, res, deps, { id, email, name, lab: '', language, emailVerified: false }, true);
}

async function login({ req, res, deps }: PublicCtx): Promise<void> {
  const input = await jsonBody(req);
  const identifier = String(input.identifier ?? input.email ?? '').trim().toLowerCase();
  if (deps.limiter.limited(req, 'login', identifier)) return send(res, 429, { error: 'Too many attempts' });
  if (identifier.length > 254 || String(input.password || '').length > 256) return send(res, 400, { error: 'Invalid credentials' });
  const found = identifier.includes('@') ? await deps.repos.users.findByEmail(identifier) : await deps.repos.users.findByUsername(identifier);
  const plain = String(input.password || '');
  const checked = await verifyPassword(plain, found);
  if (!found || !checked.ok) return send(res, 401, { error: 'Invalid credentials' });
  if (checked.rehash) await upgradeStoredPassword(deps, found.id, found.password_hash, plain);
  return startSession(req, res, deps, found, !!input.remember);
}

/** Best effort: a failed upgrade must not block a correct login. */
async function upgradeStoredPassword(deps: Deps, id: string, oldHash: string, plain: string): Promise<void> {
  try {
    const next = await hashPassword(plain);
    await deps.repos.users.upgradePassword(id, oldHash, next.salt, next.hash, next.algo);
  } catch (error) { console.error('Password hash upgrade failed:', error); }
}

async function verifyEmail({ req, res, deps }: PublicCtx): Promise<void> {
  if (deps.limiter.limited(req, 'verify')) return send(res, 429, { error: 'Too many attempts' });
  const token = String((await jsonBody(req)).token || '');
  if (!token || token.length > 200 || !(await deps.repos.users.verifyEmail(hash(token)))) return send(res, 400, { error: 'Liên kết xác minh không hợp lệ hoặc đã hết hạn.' });
  return send(res, 200, { ok: true });
}

async function resendVerification({ req, res, deps, account }: AccountCtx): Promise<void> {
  if (deps.limiter.limited(req, 'resend', account.id)) return send(res, 429, { error: 'Too many attempts' });
  const issued = await issueAndSendVerification(deps, account.id, resendIntervalSeconds);
  if (issued === 'too_soon') return send(res, 429, { error: 'Hãy đợi một phút trước khi gửi lại.', retryAfterSeconds: resendIntervalSeconds });
  return send(res, 200, { ok: true, alreadyVerified: issued === 'already_verified' });
}

async function forgotPassword({ req, res, deps }: PublicCtx): Promise<void> {
  const email = String((await jsonBody(req)).email || '').trim().toLowerCase();
  if (deps.limiter.limited(req, 'forgot', email)) return send(res, 429, { error: 'Too many attempts' });
  if (EMAIL_RE.test(email)) {
    const account = await deps.repos.users.findByEmail(email);
    if (account) {
      const token = randomBytes(32).toString('base64url');
      const link = `${deps.appOrigin}/reset-password.html?token=${encodeURIComponent(token)}`;
      // Over the per-account limit the answer stays the same, so the limit does not reveal which addresses exist.
      if (await deps.repos.users.replaceResetToken(account.id, hash(token), resetTtlSeconds, link) === 'queued') deps.kickMail();
    }
  }
  return send(res, 202, { message: 'Nếu email tồn tại, chúng tôi đã gửi liên kết đặt lại mật khẩu.' });
}

async function resetPassword({ req, res, deps }: PublicCtx): Promise<void> {
  if (deps.limiter.limited(req, 'reset')) return send(res, 429, { error: 'Too many attempts' });
  const input = await jsonBody(req);
  const token = String(input.token || '');
  const next = String(input.password || '');
  if (!token || !validPassword(next)) return send(res, 400, { error: 'Mật khẩu phải có từ 12 đến 256 ký tự.' });
  const stored = await hashPassword(next);
  const done = await deps.repos.users.resetPassword(hash(token), stored.salt, stored.hash, stored.algo);
  if (!done) return send(res, 400, { error: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.' });
  return send(res, 200, { ok: true });
}

export const publicRoutes: Route<PublicCtx>[] = [
  route('POST', '/api/register', register),
  route('POST', '/api/login', login),
  route('POST', '/api/forgot-password', forgotPassword),
  route('POST', '/api/reset-password', resetPassword),
  route('POST', '/api/verify-email', verifyEmail)
];

export const verificationRoutes: Route<AccountCtx>[] = [route('POST', '/api/resend-verification', resendVerification)];
