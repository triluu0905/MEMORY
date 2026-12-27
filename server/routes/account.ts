import { USERNAME_RE } from '../patterns.js';
import { cookies, jsonBody, send } from '../http.js';
import { hash } from '../security.js';
import { emailVerificationRequired, tableLayout } from '../config.js';
import { route, type AccountCtx, type Route } from './route.js';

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

export const accountRoutes: Route<AccountCtx>[] = [
  route('GET', '/api/me', me),
  route('POST', '/api/logout', logout),
  route('POST', '/api/logout-all', logoutAll),
  route('PATCH', '/api/me', updateMe)
];
