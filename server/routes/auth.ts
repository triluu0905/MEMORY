import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { EMAIL_RE, USERNAME_RE } from '../patterns.js';
import { jsonBody, send, type Account } from '../http.js';
import { hash, password, validPassword } from '../security.js';
import { route, type PublicCtx, type Route, type Deps } from './route.js';

const resetTtlSeconds = 60 * 60;

export async function startSession(res: ServerResponse, deps: Deps, account: Account, remember: boolean): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const age = remember ? 30 * 86400 : 86400;
  await deps.repos.users.createSession(hash(token), account.id, age);
  const secure = deps.isProduction ? '; Secure' : '';
  send(res, 200, { user: { id: account.id, email: account.email, username: account.username ?? null, name: account.name, lab: account.lab, language: account.language || 'vi' } }, { 'set-cookie': `memory_session=${token}; HttpOnly; SameSite=Lax; Path=/api${remember ? `; Max-Age=${age}` : ''}${secure}` });
}

async function sendPasswordReset(deps: Deps, email: string, token: string): Promise<void> {
  const url = `${deps.appOrigin}/reset-password.html?token=${encodeURIComponent(token)}`;
  if (!deps.mailer.configured) {
    if (!deps.isProduction) console.info(`Password reset link for ${email}: ${url}`);
    else console.error('Password reset email was not sent: SMTP_HOST and MAIL_FROM are required.');
    return;
  }
  await deps.mailer.send({
    to: email,
    subject: 'Đặt lại mật khẩu MEMORY',
    text: `Bạn đã yêu cầu đặt lại mật khẩu MEMORY. Mở liên kết này trong vòng 1 giờ: ${url}`,
    html: `<p>Bạn đã yêu cầu đặt lại mật khẩu MEMORY.</p><p><a href="${url}">Đặt lại mật khẩu</a></p><p>Liên kết hết hạn sau 1 giờ. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`
  });
}

async function register({ req, res, deps }: PublicCtx): Promise<void> {
  if (deps.limiter.limited(req)) return send(res, 429, { error: 'Too many attempts' });
  const input = await jsonBody(req);
  const email = String(input.email || '').trim().toLowerCase();
  const pass = String(input.password || '');
  const username = String(input.username || '').trim().toLowerCase() || null;
  if (username && !USERNAME_RE.test(username)) return send(res, 400, { error: 'Tên đăng nhập gồm 3 đến 30 ký tự: chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.' });
  // The display name is the username. Without a username (older clients) the sent name is kept.
  const name = username ?? String(input.name || '').trim();
  if (!EMAIL_RE.test(email) || !name || pass.length < 12 || pass.length > 256) return send(res, 400, { error: 'Name, email and password of at least 12 characters required' });
  const id = randomUUID(), salt = randomBytes(16).toString('hex');
  const created = await deps.repos.users.create({ id, email, username, name, salt, hash: password(pass, salt).toString('hex') });
  if (created === 'duplicate') return send(res, 409, { error: 'Email already registered' });
  if (created === 'duplicate_username') return send(res, 409, { error: 'Tên đăng nhập đã được sử dụng.' });
  return startSession(res, deps, { id, email, name, lab: '', language: 'vi' }, true);
}

async function login({ req, res, deps }: PublicCtx): Promise<void> {
  if (deps.limiter.limited(req)) return send(res, 429, { error: 'Too many attempts' });
  const input = await jsonBody(req);
  const identifier = String(input.identifier ?? input.email ?? '').trim().toLowerCase();
  if (identifier.length > 254 || String(input.password || '').length > 256) return send(res, 400, { error: 'Invalid credentials' });
  const found = identifier.includes('@') ? await deps.repos.users.findByEmail(identifier) : await deps.repos.users.findByUsername(identifier);
  const candidate = password(String(input.password || ''), found?.password_salt || '00000000000000000000000000000000');
  const stored = found ? Buffer.from(found.password_hash, 'hex') : Buffer.alloc(64);
  if (!found || !timingSafeEqual(candidate, stored)) return send(res, 401, { error: 'Invalid credentials' });
  return startSession(res, deps, found, !!input.remember);
}

async function forgotPassword({ req, res, deps }: PublicCtx): Promise<void> {
  if (deps.limiter.limited(req)) return send(res, 429, { error: 'Too many attempts' });
  const email = String((await jsonBody(req)).email || '').trim().toLowerCase();
  if (EMAIL_RE.test(email)) {
    const account = await deps.repos.users.findByEmail(email);
    if (account) {
      const token = randomBytes(32).toString('base64url');
      await deps.repos.users.replaceResetToken(account.id, hash(token), resetTtlSeconds);
      await sendPasswordReset(deps, account.email, token).catch(error => console.error('Password reset email failed:', error));
    }
  }
  return send(res, 202, { message: 'Nếu email tồn tại, chúng tôi đã gửi liên kết đặt lại mật khẩu.' });
}

async function resetPassword({ req, res, deps }: PublicCtx): Promise<void> {
  const input = await jsonBody(req);
  const token = String(input.token || '');
  const next = String(input.password || '');
  if (!token || !validPassword(next)) return send(res, 400, { error: 'Mật khẩu phải có từ 12 đến 256 ký tự.' });
  const salt = randomBytes(16).toString('hex');
  const done = await deps.repos.users.resetPassword(hash(token), salt, password(next, salt).toString('hex'));
  if (!done) return send(res, 400, { error: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.' });
  return send(res, 200, { ok: true });
}

export const publicRoutes: Route<PublicCtx>[] = [
  route('POST', '/api/register', register),
  route('POST', '/api/login', login),
  route('POST', '/api/forgot-password', forgotPassword),
  route('POST', '/api/reset-password', resetPassword)
];
