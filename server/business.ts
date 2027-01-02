// Business (organization) API. Mounted from server.ts after authentication.
// Not-found and no-permission answer the same way so a slug never reveals whether a business exists.
// Storage goes through OrganizationRepository; this file keeps the HTTP rules.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { validateSlug } from './slug.js';
import { featureMap, planWarning, isPlanActive, PAID_FEATURES } from './entitlements.js';
import { isUnique } from './db.js';
import { unverifiedEmail } from './http.js';
import type { FileStore } from './file-store.js';
import { EMAIL_RE, UUID_SOURCE } from './patterns.js';
import type { AdminRepository } from './repositories/admin.js';
import type { OrganizationRepository } from './repositories/organizations.js';
import { SHARE_LINK_DAYS } from './repositories/members.js';
import type { ChemicalRepository } from './repositories/chemicals.js';
import { handleLabChemicals } from './routes/chemicals.js';
import type { LabCatalogRepository } from './repositories/lab-catalog.js';
import { handleLabCatalog } from './routes/lab-catalog.js';

export type BusinessAccount = { id: string; email: string; name: string; language?: string; emailVerified?: boolean };
export interface BusinessContext {
  orgs: OrganizationRepository;
  admin: AdminRepository;
  chemicals: ChemicalRepository;
  labCatalog: LabCatalogRepository;
  account: BusinessAccount;
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  method: string;
  send: (res: ServerResponse, status: number, value: unknown) => void;
  jsonBody: (req: IncomingMessage) => Promise<Record<string, unknown>>;
  appOrigin: string;
  files: FileStore;
}

const uuid = UUID_SOURCE;
const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');

export async function handleBusiness(ctx: BusinessContext): Promise<boolean> {
  const { orgs, account, url, method, send, res } = ctx;
  const path = url.pathname;
  if (!path.startsWith('/api/orgs') && path !== '/api/slug-check' && path !== '/api/org-invitations/accept' && !path.startsWith('/api/org-share-links/')) return false;
  const notFound = () => send(res, 404, { error: 'Không tìm thấy hoặc bạn không có quyền', code: 'not_found' });
  const forbidden = (code = 'forbidden') => send(res, 403, { error: 'Bạn không có quyền thực hiện thao tác này', code });
  const suspended = () => send(res, 403, { error: 'Business đang bị tạm khóa. Hãy liên hệ hỗ trợ.', code: 'suspended' });

  if (path === '/api/slug-check' && method === 'GET') {
    const check = validateSlug(url.searchParams.get('slug'));
    if (!check.ok) return send(res, 200, { available: false, reason: check.reason }), true;
    const taken = await orgs.slugIsTaken(check.slug);
    return send(res, 200, { available: !taken, reason: taken ? 'taken' : null, slug: check.slug }), true;
  }

  if (path === '/api/org-invitations/accept' && method === 'POST') {
    const token = String((await ctx.jsonBody(ctx.req)).token || '');
    if (!token || token.length > 200) return send(res, 400, { error: 'Lời mời không hợp lệ' }), true;
    const outcome = await orgs.acceptInvitation(hashToken(token), account);
    if (outcome.status === 404) return send(res, 404, { error: 'Lời mời không hợp lệ hoặc đã hết hạn', code: 'invalid_invitation' }), true;
    if (outcome.status === 403) return send(res, 403, { error: 'Hãy đăng nhập bằng đúng email được mời', code: 'wrong_email' }), true;
    if (outcome.status === 423) return suspended(), true;
    if (outcome.status === 409) return send(res, 409, { error: 'Tài khoản này đã là admin của business khác', code: 'admin_elsewhere' }), true;
    return send(res, 200, { slug: outcome.slug }), true;
  }

  if ((path === '/api/org-share-links/preview' || path === '/api/org-share-links/accept') && method === 'POST') {
    const token = String((await ctx.jsonBody(ctx.req)).token || '');
    const invalid = () => send(res, 404, { error: 'Lời mời không hợp lệ hoặc đã hết hạn', code: 'invalid_invitation' });
    if (!token || token.length > 200) return invalid(), true;
    if (path.endsWith('/preview')) {
      const preview = await orgs.previewShareLink(hashToken(token));
      return preview ? send(res, 200, preview) : invalid(), true;
    }
    const outcome = await orgs.acceptShareLink(hashToken(token), account.id);
    if (outcome.status === 423) return suspended(), true;
    if (outcome.status === 409) return send(res, 409, { error: 'Tài khoản này đã là admin của business khác', code: 'admin_elsewhere' }), true;
    if (outcome.status !== 200) return invalid(), true;
    return send(res, 200, { slug: outcome.slug }), true;
  }

  if (path === '/api/orgs' && method === 'GET') {
    return send(res, 200, { organizations: await orgs.listForUser(account.id) }), true;
  }

  if (path === '/api/orgs' && method === 'POST') {
    const blocked = unverifiedEmail(account);
    if (blocked) return send(res, 403, blocked), true;
    const input = await ctx.jsonBody(ctx.req);
    const name = String(input.name || '').trim();
    const check = validateSlug(input.slug);
    if (!name || name.length > 120) return send(res, 400, { error: 'Tên business là bắt buộc (tối đa 120 ký tự)', code: 'invalid_name' }), true;
    if (!check.ok) return send(res, 400, { error: 'Slug không hợp lệ', code: 'invalid_slug', reason: check.reason }), true;
    const slug = check.slug;
    try {
      const created = await orgs.create({ name, slug, ownerId: account.id, workspaceName: account.language === 'en' ? 'Default' : 'Mặc định' });
      return send(res, 201, { id: created.id, slug, name, workspaceId: created.workspaceId }), true;
    } catch (error) {
      if (!isUnique(error)) throw error;
      const constraint = (error as { constraint?: string }).constraint || '';
      if (constraint.includes('one_admin')) return send(res, 409, { error: 'Bạn đã là admin của một business khác', code: 'admin_elsewhere' }), true;
      return send(res, 409, { error: 'Slug đã được dùng', code: 'slug_taken' }), true;
    }
  }

  const orgMatch = path.match(/^\/api\/orgs\/([a-z0-9-]{3,40})(\/.*)?$/);
  if (!orgMatch) return notFound(), true;
  const org = await orgs.resolveSlug(orgMatch[1]);
  const role = org ? await orgs.roleOf(org.id, account.id) : null;
  if (!org || !role) return notFound(), true;
  const rest = orgMatch[2] || '';
  const isAdmin = role === 'admin';
  const mutating = method !== 'GET';
  if (org.slug_kind === 'redirect') {
    // The old address is only a pointer. Other operations must use the current slug.
    if (rest === '' && method === 'GET') return send(res, 200, { redirectTo: org.current_slug }), true;
    return send(res, 409, { error: 'Địa chỉ này đã đổi', code: 'moved', redirectTo: org.current_slug }), true;
  }
  if (mutating && org.status === 'suspended') return suspended(), true;
  const now = new Date();
  const planState = { planCode: org.plan_code, planExpiresAt: org.plan_expires_at };

  if (rest === '' && method === 'GET') {
    const workspaces = await orgs.workspacesFor(org.id, { id: account.id, isAdmin });
    const warning = planWarning(planState, now);
    return send(res, 200, {
      id: org.id, name: org.name, slug: org.current_slug, status: org.status, role, workspaces, dateFormat: org.date_format,
      plan: { code: org.plan_code, expiresAt: org.plan_expires_at, active: isPlanActive(planState, now), warning: isAdmin ? warning : 'none', features: featureMap(planState, PAID_FEATURES, now) }
    }), true;
  }

  if (rest === '' && method === 'PATCH') {
    if (!isAdmin) return forbidden(), true;
    const dateFormat = String((await ctx.jsonBody(ctx.req)).dateFormat || '');
    if (!['dd/mm/yyyy', 'mm/dd/yyyy', 'yyyy-mm-dd'].includes(dateFormat)) return send(res, 400, { error: 'Định dạng ngày không hợp lệ' }), true;
    await orgs.setDateFormat(org.id, dateFormat);
    return send(res, 200, { dateFormat }), true;
  }

  if (rest === '/members' && method === 'GET') {
    if (!isAdmin) return forbidden(), true;
    return send(res, 200, { members: await orgs.members(org.id) }), true;
  }

  if (rest === '/activities' && method === 'GET') {
    if (!isAdmin) return forbidden(), true;
    return send(res, 200, { activities: await orgs.activities(org.id) }), true;
  }

  const memberMatch = rest.match(new RegExp(`^/members/(${uuid})$`, 'i'));
  if (memberMatch && (method === 'PATCH' || method === 'DELETE')) {
    const targetId = memberMatch[1];
    const self = targetId === account.id;
    if (!isAdmin && !(self && method === 'DELETE')) return forbidden(), true;
    const nextRole = method === 'PATCH' ? String((await ctx.jsonBody(ctx.req)).role || '') : '';
    if (method === 'PATCH' && !['admin', 'member'].includes(nextRole)) return send(res, 400, { error: 'Vai trò không hợp lệ' }), true;
    try {
      const outcome = await orgs.changeMember(org.id, targetId, account.id, method === 'PATCH' ? { type: 'role', role: nextRole as 'admin' | 'member' } : { type: 'remove', self });
      if (outcome === 'missing') return notFound(), true;
      if (outcome === 'last_admin') return send(res, 409, { error: 'Hãy chỉ định admin khác trước', code: 'last_admin' }), true;
      return send(res, 200, { ok: true }), true;
    } catch (error) {
      if (isUnique(error)) return send(res, 409, { error: 'Người này đã là admin của business khác', code: 'admin_elsewhere' }), true;
      throw error;
    }
  }

  if (rest === '/share-link') {
    if (!isAdmin) return forbidden(), true;
    if (method === 'GET') return send(res, 200, { link: await orgs.shareLink(org.id) }), true;
    if (method === 'DELETE') {
      await orgs.revokeShareLink(org.id);
      return send(res, 200, { ok: true }), true;
    }
    if (method === 'POST') {
      const blocked = unverifiedEmail(account);
      if (blocked) return send(res, 403, blocked), true;
      const linkRole = String((await ctx.jsonBody(ctx.req)).role || '');
      if (linkRole !== 'admin' && linkRole !== 'member') return send(res, 400, { error: 'Vai trò không hợp lệ' }), true;
      const token = randomBytes(32).toString('base64url');
      await orgs.createShareLink(org.id, linkRole, hashToken(token), account.id, SHARE_LINK_DAYS);
      return send(res, 201, { role: linkRole, expiresInDays: SHARE_LINK_DAYS, link: `${ctx.appOrigin}/${org.current_slug}?join=${encodeURIComponent(token)}` }), true;
    }
  }

  if (rest === '/invitations' && method === 'GET') {
    if (!isAdmin) return forbidden(), true;
    return send(res, 200, { invitations: await orgs.invitations(org.id) }), true;
  }
  if (rest === '/invitations' && method === 'POST') {
    if (!isAdmin) return forbidden(), true;
    const blocked = unverifiedEmail(account);
    if (blocked) return send(res, 403, blocked), true;
    const input = await ctx.jsonBody(ctx.req);
    const email = String(input.email || '').trim().toLowerCase(), inviteRole = String(input.role || 'member');
    if (!EMAIL_RE.test(email) || !['admin', 'member'].includes(inviteRole)) return send(res, 400, { error: 'Cần email và vai trò hợp lệ' }), true;
    const token = randomBytes(32).toString('base64url');
    const id = await orgs.invite({
      org, actorId: account.id, email, role: inviteRole as 'admin' | 'member', tokenHash: hashToken(token), byName: account.name,
      link: () => `${ctx.appOrigin}/${org.current_slug}?invite=${encodeURIComponent(token)}`
    });
    return send(res, 201, { id, email, role: inviteRole, token, expiresInDays: 7 }), true;
  }
  const inviteMatch = rest.match(new RegExp(`^/invitations/(${uuid})$`, 'i'));
  if (inviteMatch && method === 'DELETE') {
    if (!isAdmin) return forbidden(), true;
    await orgs.revokeInvitation(org.id, inviteMatch[1]);
    return send(res, 200, { ok: true }), true;
  }

  if (rest === '/workspaces' && method === 'POST') {
    if (!isAdmin) return forbidden(), true;
    const name = String((await ctx.jsonBody(ctx.req)).name || '').trim();
    if (!name || name.length > 120) return send(res, 400, { error: 'Tên team là bắt buộc' }), true;
    const id = await orgs.createWorkspace(org.id, account.id, name);
    return send(res, 201, { id, name }), true;
  }
  const workspaceMatch = rest.match(new RegExp(`^/workspaces/(${uuid})(/members(?:/(${uuid}))?)?$`, 'i'));
  if (workspaceMatch) {
    const [, workspaceId, membersPart, memberId] = workspaceMatch;
    const target = await orgs.findWorkspace(org.id, workspaceId);
    if (!target) return notFound(), true;
    if (!isAdmin) return forbidden(), true;
    if (!membersPart && method === 'PATCH') {
      const name = String((await ctx.jsonBody(ctx.req)).name || '').trim();
      if (!name || name.length > 120) return send(res, 400, { error: 'Tên team là bắt buộc' }), true;
      await orgs.renameWorkspace(workspaceId, name);
      return send(res, 200, { id: workspaceId, name }), true;
    }
    if (!membersPart && method === 'DELETE') {
      // Deleting cannot be undone, so the caller must type the exact workspace name.
      if (String((await ctx.jsonBody(ctx.req)).confirmName || '') !== target.name) return send(res, 400, { error: 'Nhập đúng tên team để xác nhận', code: 'confirm_name' }), true;
      const stored = await orgs.deleteWorkspace(org.id, account.id, target);
      await Promise.all(stored.map(name => ctx.files.remove(name)));
      return send(res, 200, { ok: true }), true;
    }
    if (membersPart && !memberId && method === 'GET') {
      return send(res, 200, { members: await orgs.workspaceMembers(workspaceId) }), true;
    }
    if (membersPart && !memberId && method === 'POST') {
      const input = await ctx.jsonBody(ctx.req);
      const userId = String(input.userId || ''), memberRole = String(input.role || '');
      if (!['editor', 'viewer'].includes(memberRole) || !new RegExp(`^${uuid}$`, 'i').test(userId)) return send(res, 400, { error: 'Cần thành viên và vai trò hợp lệ' }), true;
      if (!await orgs.roleOf(org.id, userId)) return send(res, 400, { error: 'Người này chưa thuộc business', code: 'not_org_member' }), true;
      await orgs.setWorkspaceMember(workspaceId, userId, memberRole);
      return send(res, 200, { ok: true }), true;
    }
    if (membersPart && memberId && method === 'DELETE') {
      await orgs.removeWorkspaceMember(workspaceId, memberId);
      return send(res, 200, { ok: true }), true;
    }
  }

  if (rest === '/slug-change' && method === 'GET') {
    if (!isAdmin) return forbidden(), true;
    return send(res, 200, { requests: await orgs.slugRequests(org.id) }), true;
  }
  if (rest === '/slug-change' && method === 'POST') {
    if (!isAdmin) return forbidden(), true;
    const check = validateSlug((await ctx.jsonBody(ctx.req)).slug);
    if (!check.ok) return send(res, 400, { error: 'Slug không hợp lệ', code: 'invalid_slug', reason: check.reason }), true;
    if (check.slug === org.current_slug) return send(res, 400, { error: 'Slug mới trùng slug hiện tại', code: 'same_slug' }), true;
    if (await orgs.slugIsTaken(check.slug)) return send(res, 409, { error: 'Slug đã được dùng', code: 'slug_taken' }), true;
    try {
      const requestId = await orgs.requestSlugChange({
        org: { id: org.id, name: org.name, currentSlug: org.current_slug }, actor: { id: account.id, name: account.name },
        newSlug: check.slug, link: `${ctx.appOrigin}/admin.html`
      });
      return send(res, 201, { id: requestId, newSlug: check.slug, status: 'pending' }), true;
    } catch (error) {
      if (isUnique(error)) return send(res, 409, { error: 'Đã có một yêu cầu đổi slug đang chờ xử lý', code: 'request_open' }), true;
      throw error;
    }
  }
  const slugCancel = rest.match(new RegExp(`^/slug-change/(${uuid})$`, 'i'));
  if (slugCancel && method === 'DELETE') {
    if (!isAdmin) return forbidden(), true;
    const cancelled = await orgs.cancelSlugRequest(org.id, slugCancel[1]);
    return cancelled ? send(res, 200, { ok: true }) : send(res, 409, { error: 'Chỉ hủy được yêu cầu đang chờ duyệt', code: 'not_pending' }), true;
  }

  if (rest === '/chemicals' || rest.startsWith('/chemicals/')) return await handleLabChemicals({ chemicals: ctx.chemicals, org, account, isAdmin, rest, method, req: ctx.req, res, jsonBody: ctx.jsonBody, send }), true;
  if (rest === '/report-header' || rest === '/catalog' || rest.startsWith('/catalog/')) {
    return await handleLabCatalog({ labCatalog: ctx.labCatalog, org, account, isAdmin, rest, method, req: ctx.req, res, jsonBody: ctx.jsonBody, send }), true;
  }
  return notFound(), true;
}
