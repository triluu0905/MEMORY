import { randomBytes } from 'node:crypto';
import { jsonBody, send, unverifiedEmail } from '../http.js';
import { EMAIL_RE } from '../patterns.js';
import { hash } from '../security.js';
import { SHARE_LINK_DAYS, type InviteResult } from '../repositories/members.js';
import { INVITE_LIMITS } from '../invitation-limits.js';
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

const LIMIT_TEXT: Record<string, string> = {
  workspace_hour: 'Đã gửi quá nhiều lời mời trong giờ này', workspace_day: 'Đã gửi quá nhiều lời mời trong ngày', inviter_hour: 'Bạn đã gửi quá nhiều lời mời trong giờ này',
  recipient_day: 'Địa chỉ này đã nhận đủ số thư mời trong ngày', resend_wait: 'Vừa gửi thư xong, hãy chờ rồi gửi lại', resend_max: 'Đã gửi lại tối đa 3 lần, hãy tạo lời mời mới', pending_full: 'Có quá nhiều lời mời đang chờ, hãy thu hồi bớt'
};
function outcome(res: AccountCtx['res'], result: InviteResult, extra: Record<string, unknown>): void {
  if (result.status === 'not_found') return send(res, 404, { error: 'Invitation not found' });
  if (result.status === 'limited') return send(res, 429, { error: LIMIT_TEXT[result.reason] ?? 'Too many invitations', reason: result.reason, retryAfterSeconds: result.retryAfterSeconds });
  return send(res, 201, { id: result.id, mailed: result.mailed, expiresInDays: 7, ...extra });
}

async function invite({ req, res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  const blocked = unverifiedEmail(account); if (blocked) return send(res, 403, blocked);
  if (await deps.access.personalRole(account, m[1]!) !== 'owner') return send(res, 403, { error: 'Only the owner can invite members' });
  const input = await jsonBody(req), email = String(input.email || '').trim().toLowerCase(), role = String(input.role || 'editor');
  const message = typeof input.message === 'string' ? input.message.trim() : '', notify = input.notify !== false;
  if (!EMAIL_RE.test(email) || !['editor', 'viewer'].includes(role)) return send(res, 400, { error: 'A valid email and role are required' });
  if (message.length > INVITE_LIMITS.messageMax) return send(res, 400, { error: 'Message is too long' });
  const token = randomBytes(32).toString('base64url');
  const result = await deps.repos.members.invite(m[1]!, email, role, hash(token), account.id, { notify, message, link: `${deps.appOrigin}/app.html?invite=${encodeURIComponent(token)}` });
  return outcome(res, result, { email, role, token });
}

async function resend({ res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  const blocked = unverifiedEmail(account); if (blocked) return send(res, 403, blocked);
  if (await deps.access.personalRole(account, m[1]!) !== 'owner') return send(res, 403, { error: 'Only the owner can resend invitations' });
  const token = randomBytes(32).toString('base64url');
  return outcome(res, await deps.repos.members.resend(m[1]!, m[2]!, hash(token), account.id, `${deps.appOrigin}/app.html?invite=${encodeURIComponent(token)}`), { token });
}

async function revoke({ res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  if (await deps.access.personalRole(account, m[1]!) !== 'owner') return send(res, 403, { error: 'Only the owner can revoke invitations' });
  if (!await deps.repos.members.revoke(m[1]!, m[2]!)) return send(res, 404, { error: 'Invitation not found' });
  return send(res, 200, { ok: true });
}

async function shareLinkGet({ res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  if (await deps.access.personalRole(account, m[1]!) !== 'owner') return send(res, 403, { error: 'Only the owner can manage the share link' });
  return send(res, 200, { link: await deps.repos.members.shareLink(m[1]!) });
}

async function shareLinkCreate({ req, res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  const blocked = unverifiedEmail(account); if (blocked) return send(res, 403, blocked);
  if (await deps.access.personalRole(account, m[1]!) !== 'owner') return send(res, 403, { error: 'Only the owner can manage the share link' });
  const role = String((await jsonBody(req)).role || 'viewer');
  if (!['editor', 'viewer'].includes(role)) return send(res, 400, { error: 'A valid role is required' });
  const token = randomBytes(32).toString('base64url');
  await deps.repos.members.createShareLink(m[1]!, role, hash(token), account.id, SHARE_LINK_DAYS);
  return send(res, 201, { token, role, expiresInDays: SHARE_LINK_DAYS, link: `${deps.appOrigin}/app.html?invite=${encodeURIComponent(token)}` });
}

async function shareLinkRevoke({ res, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  if (await deps.access.personalRole(account, m[1]!) !== 'owner') return send(res, 403, { error: 'Only the owner can manage the share link' });
  await deps.repos.members.revokeShareLink(m[1]!);
  return send(res, 200, { ok: true });
}

async function preview({ req, res, deps, account }: AccountCtx): Promise<void> {
  const token = String((await jsonBody(req)).token || '');
  if (!token || token.length > 200) return send(res, 400, { error: 'Invalid invitation' });
  const found = await deps.repos.members.preview(hash(token), account);
  return found ? send(res, 200, found) : send(res, 404, { error: 'Invitation is invalid or expired' });
}

async function decline({ req, res, deps, account }: AccountCtx): Promise<void> {
  const token = String((await jsonBody(req)).token || '');
  if (!token || token.length > 200) return send(res, 400, { error: 'Invalid invitation' });
  const result = await deps.repos.members.decline(hash(token), account);
  if (result === 'invalid') return send(res, 404, { error: 'Invitation is invalid or expired' });
  if (result === 'wrong_email') return send(res, 403, { error: 'Sign in with the invited email' });
  return send(res, 200, { ok: true });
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
  route('POST', `/api/workspaces/(${UUID})/invitations/(${UUID})/resend`, resend),
  route('DELETE', `/api/workspaces/(${UUID})/invitations/(${UUID})`, revoke),
  route('GET', `/api/workspaces/(${UUID})/share-link`, shareLinkGet),
  route('POST', `/api/workspaces/(${UUID})/share-link`, shareLinkCreate),
  route('DELETE', `/api/workspaces/(${UUID})/share-link`, shareLinkRevoke),
  route('POST', '/api/invitations/preview', preview),
  route('POST', '/api/invitations/decline', decline),
  route('POST', '/api/invitations/accept', accept)
];
