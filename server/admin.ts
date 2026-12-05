// System admin API (80/20 set). It reads and changes business metadata only, never workspace content.
// Storage goes through AdminRepository; this file keeps the HTTP rules.
import type { BusinessContext } from './business.js';
import { isUnique } from './db.js';
import { UUID_SOURCE } from './patterns.js';
import { planExpiryAfterPayment } from './payments/rules.js';

const uuid = UUID_SOURCE;

export async function handleAdmin(ctx: BusinessContext): Promise<boolean> {
  const { admin: store, account, url, method, send, res } = ctx;
  const path = url.pathname;
  if (!path.startsWith('/api/admin/')) return false;
  // Same answer as an unknown route, so the admin area is not discoverable.
  if (!await store.isSystemAdmin(account.id)) return send(res, 404, { error: 'Not found' }), true;

  if (path === '/api/admin/me' && method === 'GET') return send(res, 200, { ok: true }), true;

  if (path === '/api/admin/slug-requests' && method === 'GET') {
    const status = url.searchParams.get('status') || 'pending';
    if (!['pending', 'approved', 'rejected', 'cancelled', 'applied'].includes(status)) return send(res, 400, { error: 'Invalid status' }), true;
    return send(res, 200, { requests: await store.slugRequests(status) }), true;
  }

  const decision = path.match(new RegExp(`^/api/admin/slug-requests/(${uuid})/(approve|reject)$`, 'i'));
  if (decision && method === 'POST') {
    const [, requestId, verb] = decision;
    const input = await ctx.jsonBody(ctx.req);
    const reason = String(input.reason || '').trim().slice(0, 500);
    if (verb === 'reject' && !reason) return send(res, 400, { error: 'Cần lý do từ chối', code: 'reason_required' }), true;
    try {
      const outcome = await store.decideSlugRequest({ requestId, verb: verb as 'approve' | 'reject', reason, actorId: account.id, appOrigin: ctx.appOrigin });
      if (outcome.status === 404) return send(res, 404, { error: 'Not found' }), true;
      if (outcome.status === 409) return send(res, 409, { error: 'Yêu cầu không còn ở trạng thái chờ duyệt', code: outcome.code }), true;
      return send(res, 200, outcome), true;
    } catch (error) {
      if (isUnique(error)) return send(res, 409, { error: 'Slug mới vừa bị người khác dùng', code: 'slug_taken' }), true;
      throw error;
    }
  }

  if (path === '/api/admin/mail-failed' && method === 'GET') return send(res, 200, { mail: await store.failedMail() }), true;

  const mailAction = path.match(new RegExp(`^/api/admin/mail/(${uuid})/(resend|dismiss)$`, 'i'));
  if (mailAction && method === 'POST') {
    const [, mailId, verb] = mailAction;
    const done = verb === 'resend' ? await store.resendMail(mailId, account.id) : await store.dismissMail(mailId, account.id);
    if (!done) return send(res, 409, { error: verb === 'resend' ? 'Mail này không gửi lại được' : 'Mail này không còn ở trạng thái lỗi', code: 'mail_not_failed' }), true;
    return send(res, 200, { ok: true }), true;
  }

  if (path === '/api/admin/orgs' && method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
    return send(res, 200, { organizations: await store.searchOrgs(q) }), true;
  }

  const orgMatch = path.match(new RegExp(`^/api/admin/orgs/(${uuid})(/[a-z-]+)?$`, 'i'));
  if (orgMatch) {
    const [, orgId, action = ''] = orgMatch;
    const org = await store.findOrg(orgId);
    if (!org) return send(res, 404, { error: 'Not found' }), true;

    if (action === '' && method === 'GET') {
      const detail = await store.orgDetail(orgId);
      return send(res, 200, { ...org, members: detail.members, workspaceCount: detail.workspaceCount, slugs: detail.slugs }), true;
    }
    if ((action === '/suspend' || action === '/unsuspend') && method === 'POST') {
      const next = action === '/suspend' ? 'suspended' : 'active';
      const reason = String((await ctx.jsonBody(ctx.req)).reason || '').trim().slice(0, 500);
      await store.setStatus(orgId, next, account.id, reason);
      return send(res, 200, { status: next }), true;
    }
    if (action === '/activate-plan' && method === 'POST') {
      const input = await ctx.jsonBody(ctx.req);
      const planCode = String(input.planCode || '').trim().slice(0, 40);
      const days = Number(input.days);
      if (!planCode || !Number.isInteger(days) || days < 1 || days > 3650) return send(res, 400, { error: 'Cần mã gói và số ngày hợp lệ (1 đến 3650)' }), true;
      const expires = planExpiryAfterPayment(org.plan_expires_at, new Date(), days);
      await store.activatePlan(orgId, { code: planCode, days, expires, note: String(input.note || '').slice(0, 300) }, account.id);
      return send(res, 200, { planCode, planExpiresAt: expires }), true;
    }
    if (action === '/reassign-admin' && method === 'POST') {
      const body = await ctx.jsonBody(ctx.req);
      const email = String(body.email || '').trim().toLowerCase();
      let userId = String(body.userId || '');
      if (email) {
        const memberId = await store.memberIdByEmail(orgId, email);
        if (!memberId) return send(res, 400, { error: 'Người này chưa thuộc business', code: 'not_member' }), true;
        userId = memberId;
      }
      if (!new RegExp(`^${uuid}$`, 'i').test(userId)) return send(res, 400, { error: 'Cần email hoặc userId hợp lệ' }), true;
      try {
        const outcome = await store.reassignAdmin(orgId, userId, account.id);
        if (outcome === 'has_admin') return send(res, 409, { error: 'Business vẫn còn admin', code: 'has_admin' }), true;
        if (outcome === 'not_member') return send(res, 400, { error: 'Người này chưa thuộc business', code: 'not_member' }), true;
        return send(res, 200, { ok: true }), true;
      } catch (error) {
        if (isUnique(error)) return send(res, 409, { error: 'Người này đã là admin của business khác', code: 'admin_elsewhere' }), true;
        throw error;
      }
    }
    return send(res, 404, { error: 'Not found' }), true;
  }

  if (path === '/api/admin/orders' && method === 'GET') return send(res, 200, { orders: await store.orders() }), true;
  if (path === '/api/admin/audit' && method === 'GET') return send(res, 200, { audit: await store.audit() }), true;
  return send(res, 404, { error: 'Not found' }), true;
}
