import { cookies, jsonBody, send } from '../http.js';
import { hash } from '../security.js';
import { route, type AccountCtx, type Route } from './route.js';

const me = async ({ res, account }: AccountCtx): Promise<void> => send(res, 200, { user: account });

async function logout({ req, res, deps }: AccountCtx): Promise<void> {
  const token = cookies(req).memory_session;
  if (token) await deps.repos.users.deleteSession(hash(token));
  return send(res, 200, { ok: true }, { 'set-cookie': 'memory_session=; HttpOnly; SameSite=Lax; Path=/api; Max-Age=0' });
}

async function updateMe({ req, res, deps, account }: AccountCtx): Promise<void> {
  const input = await jsonBody(req);
  const name = String(input.name || '').trim().slice(0, 120), lab = String(input.lab || '').trim().slice(0, 120);
  const language = input.language === undefined ? account.language : input.language;
  if (!name) return send(res, 400, { error: 'Name required' });
  if (language !== 'vi' && language !== 'en') return send(res, 400, { error: 'Unsupported language' });
  return send(res, 200, { user: await deps.repos.users.updateProfile(account.id, name, lab, language) });
}

export const accountRoutes: Route<AccountCtx>[] = [
  route('GET', '/api/me', me),
  route('POST', '/api/logout', logout),
  route('PATCH', '/api/me', updateMe)
];
