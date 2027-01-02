import { USERNAME_RE } from '../patterns.js';
import { cookies, jsonBody, send } from '../http.js';
import { hash, hashPassword, validPassword, verifyPassword } from '../security.js';
import { emailVerificationRequired, tableLayout } from '../config.js';
import { route, UUID, type AccountCtx, type Route } from './route.js';

const me = async ({ res, account }: AccountCtx): Promise<void> => send(res, 200, { user: emailVerificationRequired ? account : { ...account, emailVerificationRequired: false }, features: { tableLayout } });

async function logout({ req, res, deps, account }: AccountCtx): Promise<void> {
  await deps.repos.projects.closeBatchesFor(account.id);
  const token = cookies(req).memory_session;
  if (token) await deps.repos.users.deleteSession(hash(token));
  return send(res, 200, { ok: true }, { 'set-cookie': 'memory_session=; HttpOnly; SameSite=Lax; Path=/api; Max-Age=0' });
}

/** Sign out every device: drop all sessions of this account, including the current one. */
async function logoutAll({ res, deps, account }: AccountCtx): Promise<void> {
  await deps.repos.projects.closeBatchesFor(account.id);
  await deps.repos.users.deleteAllSessions(account.id);
  return send(res, 200, { ok: true }, { 'set-cookie': 'memory_session=; HttpOnly; SameSite=Lax; Path=/api; Max-Age=0' });
}

/** The devices signed in to this account. The token hash stays on the server. */
async function sessions({ req, res, deps, account }: AccountCtx): Promise<void> {
  return send(res, 200, { sessions: await deps.repos.users.listSessions(account.id, hash(cookies(req).memory_session!)) });
}

/** Sign out one other device. The device in use signs out with /api/logout, which also clears its cookie. */
async function endSession({ req, res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  const list = await deps.repos.users.listSessions(account.id, hash(cookies(req).memory_session!));
  const id = m[1]!.toLowerCase();
  if (list.some(s => s.current && s.id === id)) return send(res, 400, { error: 'Đây là thiết bị bạn đang dùng. Hãy dùng nút Đăng xuất.' });
  // Already gone is what the person wanted, but say so: the page then reloads its list.
  if (!(await deps.repos.users.deleteSessionById(account.id, id))) return send(res, 404, { error: 'Thiết bị này đã đăng xuất.' });
  return send(res, 200, { ok: true });
}

async function updateMe({ req, res, deps, account }: AccountCtx): Promise<void> {
  const input = await jsonBody(req);
  const sentName = String(input.name || '').trim().slice(0, 120), lab = String(input.lab || '').trim().slice(0, 120);
  const language = input.language === undefined ? account.language : input.language;
  const username = input.username === undefined ? undefined : String(input.username || '').trim().toLowerCase() || null;
  if (username && !USERNAME_RE.test(username)) return send(res, 400, { error: 'Tên đăng nhập gồm 3 đến 30 ký tự: chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.' });
  // Setting a username also sets the display name; otherwise the name stays as sent.
  const name = username || sentName;
  if (!name) return send(res, 400, { error: 'Name required' });
  if (language !== 'vi' && language !== 'en') return send(res, 400, { error: 'Unsupported language' });
  const user = await deps.repos.users.updateProfile(account.id, name, lab, language, username);
  if (user === 'duplicate_username') return send(res, 409, { error: 'Tên đăng nhập đã được sử dụng.' });
  return send(res, 200, { user });
}

/** Change the password of the signed-in account only; ids or emails in the body are ignored. */
async function changePassword({ req, res, deps, account }: AccountCtx): Promise<void> {
  if (deps.limiter.limited(req, 'password', account.id)) return send(res, 429, { error: 'Too many attempts' });
  const input = await jsonBody(req);
  const current = typeof input.currentPassword === 'string' ? input.currentPassword : '';
  const next = typeof input.newPassword === 'string' ? input.newPassword : '';
  const stored = await deps.repos.users.passwordOf(account.id);
  // 400, not 401: the page must not take a mistyped password for an ended session.
  if (!stored || !current || current.length > 256 || !(await verifyPassword(current, stored)).ok) return send(res, 400, { error: 'Mật khẩu hiện tại không đúng.', code: 'wrong_password' });
  if (!validPassword(next)) return send(res, 400, { error: 'Mật khẩu phải có từ 12 đến 256 ký tự.' });
  if (next === current) return send(res, 400, { error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });
  const token = cookies(req).memory_session!;
  const changed = await deps.repos.users.changePassword(account.id, stored.password_hash, await hashPassword(next), hash(token), `${deps.appOrigin}/forgot-password.html`);
  if (!changed) return send(res, 409, { error: 'Mật khẩu vừa được đổi ở nơi khác. Hãy thử lại.' });
  deps.kickMail();
  return send(res, 200, { ok: true });
}

export const accountRoutes: Route<AccountCtx>[] = [
  route('GET', '/api/me', me),
  route('POST', '/api/logout', logout),
  route('POST', '/api/logout-all', logoutAll),
  route('GET', '/api/sessions', sessions),
  route('DELETE', `/api/sessions/(${UUID})`, endSession),
  route('POST', '/api/change-password', changePassword),
  route('PATCH', '/api/me', updateMe)
];
