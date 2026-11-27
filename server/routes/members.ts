import { randomBytes } from 'node:crypto';
import { jsonBody, send } from '../http.js';
import { EMAIL_RE } from '../patterns.js';
import { hash } from '../security.js';
import { route, UUID, type AccountCtx, type Route } from './route.js';

async function list({ res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  const role = await deps.access.personalRole(account, m[1]!);
  if (!role) return send(res, 403, { error: 'Workspace access denied' });
  return send(res, 200, { members: await deps.repos.members.list(m[1]!), role });
}

async function remove({ res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  const [, ownerId, userId] = m;
  if (await deps.access.personalRole(account, ownerId!) !== 'owner') return send(res, 403, { error: 'Only the owner can remove members' });
  if (ownerId === userId) return send(res, 400, { error: 'The owner cannot be removed' });
  if (!await deps.repos.members.remove(ownerId!, userId!)) return send(res, 404, { error: 'Member not found' });
  await deps.repos.members.addActivity(ownerId!, userId!, 'member_removed');
  return send(res, 200, { ok: true });
}

async function activities({ res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  // Read-only and shown for every workspace the app opens; business workspaces simply have no personal-member events.
  if (!await deps.access.accessFor(account, m[1]!)) return send(res, 403, { error: 'Workspace access denied' });
  return send(res, 200, { activities: await deps.repos.members.activities(m[1]!) });
}

async function invitations({ res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  if (await deps.access.personalRole(account, m[1]!) !== 'owner') return send(res, 403, { error: 'Only the owner can manage invitations' });
  return send(res, 200, { invitations: await deps.repos.members.invitations(m[1]!) });
}

async function invite({ req, res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  if (await deps.access.personalRole(account, m[1]!) !== 'owner') return send(res, 403, { error: 'Only the owner can invite members' });
  const input = await jsonBody(req), email = String(input.email || '').trim().toLowerCase(), role = String(input.role || 'editor');
  if (!EMAIL_RE.test(email) || !['editor', 'viewer'].includes(role)) return send(res, 400, { error: 'A valid email and role are required' });
  const token = randomBytes(32).toString('base64url');
  const id = await deps.repos.members.invite(m[1]!, email, role, hash(token), account.id);
  return send(res, 201, { id, email, role, token, expiresInDays: 7 });
}

async function accept({ req, res, deps, account }: AccountCtx): Promise<void> {
  const token = String((await jsonBody(req)).token || '');
  if (!token || token.length > 200) return send(res, 400, { error: 'Invalid invitation' });
  const result = await deps.repos.members.accept(hash(token), account);
  if (result.status === 'invalid') return send(res, 404, { error: 'Invitation is invalid or expired' });
  if (result.status === 'wrong_email') return send(res, 403, { error: 'Sign in with the invited email to join this workspace' });
  return send(res, 200, { workspaceId: result.workspaceId, role: result.role });
}

export const memberRoutes: Route<AccountCtx>[] = [
  route('GET', `/api/workspaces/(${UUID})/members`, list),
  route('DELETE', `/api/workspaces/(${UUID})/members/(${UUID})`, remove),
  route('GET', `/api/workspaces/(${UUID})/activities`, activities),
  route('GET', `/api/workspaces/(${UUID})/invitations`, invitations),
  route('POST', `/api/workspaces/(${UUID})/invitations`, invite),
  route('POST', '/api/invitations/accept', accept)
];
