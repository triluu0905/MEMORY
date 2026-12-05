// Storage for the system-admin area. Business metadata only, never workspace content.
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { slugDelaySeconds, redirectDays } from '../config.js';
import { withTransaction } from '../db.js';
import { enqueueMail } from '../outbox.js';

type Db = Pick<pg.Pool, 'query'>;
export type SlugDecision = { status: 404 } | { status: 409; code: 'not_pending' } | { status: 200; result: 'rejected' } | { status: 200; result: 'approved'; applyAt: string };
export type ReassignOutcome = 'ok' | 'has_admin' | 'not_member';

export interface AdminRepository {
  isSystemAdmin(userId: string): Promise<boolean>;
  slugRequests(status: string): Promise<unknown[]>;
  decideSlugRequest(input: { requestId: string; verb: 'approve' | 'reject'; reason: string; actorId: string; appOrigin: string }): Promise<SlugDecision>;
  searchOrgs(query: string): Promise<unknown[]>;
  findOrg(orgId: string): Promise<{ id: string; name: string; status: string; plan_code: string | null; plan_expires_at: Date | null } | null>;
  orgDetail(orgId: string): Promise<{ members: unknown[]; workspaceCount: number; slugs: unknown[] }>;
  setStatus(orgId: string, next: 'active' | 'suspended', actorId: string, reason: string): Promise<void>;
  activatePlan(orgId: string, plan: { code: string; days: number; expires: Date; note: string }, actorId: string): Promise<void>;
  memberIdByEmail(orgId: string, email: string): Promise<string | null>;
  reassignAdmin(orgId: string, userId: string, actorId: string): Promise<ReassignOutcome>;
  orders(): Promise<unknown[]>;
  audit(): Promise<unknown[]>;
  /** Mail that gave up after every retry. `resendable` is false when the body was blanked because it held a one-time link. */
  failedMail(): Promise<unknown[]>;
  /** Queue a failed mail again. False when it is not failed or has no body left to send. */
  resendMail(mailId: string, actorId: string): Promise<boolean>;
  /** Remove a failed mail from the list. False when it is not failed. */
  dismissMail(mailId: string, actorId: string): Promise<boolean>;
}

async function audit(db: Db, actorId: string, action: string, organizationId: string | null, detail: Record<string, unknown> = {}): Promise<void> {
  await db.query('INSERT INTO admin_audit_log(id,actor_id,action,organization_id,detail) VALUES($1,$2,$3,$4,$5::jsonb)', [randomUUID(), actorId, action, organizationId, JSON.stringify(detail)]);
}

export class PgAdminRepository implements AdminRepository {
  constructor(private readonly pool: pg.Pool) {}

  async isSystemAdmin(userId: string): Promise<boolean> {
    const flag = await this.pool.query('SELECT is_system_admin FROM users WHERE id=$1', [userId]);
    return !!flag.rows[0]?.is_system_admin;
  }

  async slugRequests(status: string): Promise<unknown[]> {
    const { rows } = await this.pool.query(`SELECT r.id,r.status,r.old_slug,r.new_slug,r.reason,r.apply_at,r.created_at,o.id AS organization_id,o.name AS organization_name,u.name AS requested_by,u.email AS requested_by_email
      FROM slug_change_requests r JOIN organizations o ON o.id=r.organization_id LEFT JOIN users u ON u.id=r.requested_by
      WHERE r.status=$1 ORDER BY r.created_at LIMIT 100`, [status]);
    return rows;
  }

  decideSlugRequest(input: { requestId: string; verb: 'approve' | 'reject'; reason: string; actorId: string; appOrigin: string }): Promise<SlugDecision> {
    const { requestId, verb, reason, actorId } = input;
    return withTransaction(this.pool, async (client): Promise<SlugDecision> => {
      const found = await client.query("SELECT r.*,o.name AS org_name FROM slug_change_requests r JOIN organizations o ON o.id=r.organization_id WHERE r.id=$1 FOR UPDATE OF r", [requestId]);
      const request = found.rows[0];
      if (!request) return { status: 404 };
      if (request.status !== 'pending') return { status: 409, code: 'not_pending' };
      const admins = await client.query("SELECT u.email,u.language FROM organization_members m JOIN users u ON u.id=m.user_id WHERE m.organization_id=$1 AND m.role='admin'", [request.organization_id]);
      if (verb === 'reject') {
        await client.query("UPDATE slug_change_requests SET status='rejected',reason=$2,decided_by=$3,decided_at=now() WHERE id=$1", [requestId, reason, actorId]);
        for (const admin of admins.rows) await enqueueMail(client, `slug-rejected:${requestId}:${admin.email}`, admin, 'slug_rejected_admin', { org: request.org_name, newSlug: request.new_slug, reason });
        await audit(client, actorId, 'slug_request_rejected', request.organization_id, { requestId, newSlug: request.new_slug, reason });
        return { status: 200, result: 'rejected' };
      }
      // Reserve the new slug now. Expired redirects are freed first; a live row makes the insert fail with 23505.
      await client.query("DELETE FROM organization_slugs WHERE slug=$1 AND expires_at IS NOT NULL AND expires_at<=now()", [request.new_slug]);
      await client.query("INSERT INTO organization_slugs(slug,organization_id,kind) VALUES($1,$2,'reserved')", [request.new_slug, request.organization_id]);
      const updated = await client.query("UPDATE slug_change_requests SET status='approved',decided_by=$2,decided_at=now(),apply_at=now()+($3 * interval '1 second') WHERE id=$1 RETURNING apply_at", [requestId, actorId, slugDelaySeconds()]);
      const applyAt = (updated.rows[0].apply_at as Date).toISOString();
      const members = await client.query('SELECT u.email,u.language FROM organization_members m JOIN users u ON u.id=m.user_id WHERE m.organization_id=$1', [request.organization_id]);
      const params = { org: request.org_name, oldSlug: request.old_slug, newSlug: request.new_slug, applyAt, redirectDays: String(redirectDays()), link: `${input.appOrigin}/${request.new_slug}` };
      for (const admin of admins.rows) await enqueueMail(client, `slug-approved-admin:${requestId}:${admin.email}`, admin, 'slug_approved_admin', params);
      const adminEmails = new Set(admins.rows.map((row: { email: string }) => row.email));
      for (const member of members.rows) if (!adminEmails.has(member.email)) await enqueueMail(client, `slug-approved-member:${requestId}:${member.email}`, member, 'slug_approved_member', params);
      await audit(client, actorId, 'slug_request_approved', request.organization_id, { requestId, newSlug: request.new_slug, applyAt });
      return { status: 200, result: 'approved', applyAt };
    });
  }

  async searchOrgs(query: string): Promise<unknown[]> {
    const like = `%${query.replace(/[%_\\]/g, '\\$&')}%`;
    const { rows } = await this.pool.query(`SELECT o.id,o.name,o.status,o.plan_code,o.plan_expires_at,o.created_at,cur.slug,
        (SELECT count(*)::int FROM organization_members m WHERE m.organization_id=o.id) AS member_count,
        (SELECT count(*)::int FROM organization_members m WHERE m.organization_id=o.id AND m.role='admin') AS admin_count
      FROM organizations o LEFT JOIN organization_slugs cur ON cur.organization_id=o.id AND cur.kind='current'
      WHERE $1='' OR lower(o.name) LIKE $2 OR EXISTS (SELECT 1 FROM organization_slugs s WHERE s.organization_id=o.id AND s.slug LIKE $2)
      ORDER BY o.created_at DESC LIMIT 100`, [query, like]);
    return rows;
  }

  async findOrg(orgId: string) {
    const found = await this.pool.query('SELECT id,name,status,plan_code,plan_expires_at FROM organizations WHERE id=$1', [orgId]);
    return found.rows[0] || null;
  }

  async orgDetail(orgId: string): Promise<{ members: unknown[]; workspaceCount: number; slugs: unknown[] }> {
    // Metadata only: members and counts. No workspace data, by design.
    const members = await this.pool.query('SELECT u.id,u.name,u.email,m.role FROM organization_members m JOIN users u ON u.id=m.user_id WHERE m.organization_id=$1 ORDER BY m.role,u.name', [orgId]);
    const counts = await this.pool.query("SELECT count(*)::int AS workspaces FROM workspace_registry WHERE organization_id=$1", [orgId]);
    const slugs = await this.pool.query('SELECT slug,kind,expires_at FROM organization_slugs WHERE organization_id=$1 ORDER BY created_at', [orgId]);
    return { members: members.rows, workspaceCount: counts.rows[0].workspaces, slugs: slugs.rows };
  }

  async setStatus(orgId: string, next: 'active' | 'suspended', actorId: string, reason: string): Promise<void> {
    await withTransaction(this.pool, async client => {
      await client.query('UPDATE organizations SET status=$2 WHERE id=$1', [orgId, next]);
      await audit(client, actorId, next === 'suspended' ? 'org_suspended' : 'org_unsuspended', orgId, { reason });
    });
  }

  async activatePlan(orgId: string, plan: { code: string; days: number; expires: Date; note: string }, actorId: string): Promise<void> {
    await withTransaction(this.pool, async client => {
      await client.query('UPDATE organizations SET plan_code=$2,plan_expires_at=$3 WHERE id=$1', [orgId, plan.code, plan.expires]);
      await audit(client, actorId, 'plan_activated_manually', orgId, { planCode: plan.code, days: plan.days, expires: plan.expires.toISOString(), note: plan.note });
    });
  }

  async memberIdByEmail(orgId: string, email: string): Promise<string | null> {
    const found = await this.pool.query('SELECT m.user_id FROM organization_members m JOIN users u ON u.id=m.user_id WHERE m.organization_id=$1 AND lower(u.email)=$2', [orgId, email]);
    return found.rowCount ? String(found.rows[0].user_id) : null;
  }

  reassignAdmin(orgId: string, userId: string, actorId: string): Promise<ReassignOutcome> {
    return withTransaction(this.pool, async (client): Promise<ReassignOutcome> => {
      const admins = await client.query("SELECT 1 FROM organization_members WHERE organization_id=$1 AND role='admin' FOR UPDATE", [orgId]);
      if (admins.rowCount) return 'has_admin';
      const member = await client.query('SELECT 1 FROM organization_members WHERE organization_id=$1 AND user_id=$2', [orgId, userId]);
      if (!member.rowCount) return 'not_member';
      await client.query("UPDATE organization_members SET role='admin' WHERE organization_id=$1 AND user_id=$2", [orgId, userId]);
      await audit(client, actorId, 'admin_reassigned', orgId, { userId });
      return 'ok';
    });
  }

  async orders(): Promise<unknown[]> {
    const { rows } = await this.pool.query(`SELECT p.id,p.provider,p.provider_ref,p.plan_code,p.plan_days,p.amount,p.currency,p.status,p.created_at,p.settled_at,o.name AS organization_name
      FROM payment_orders p JOIN organizations o ON o.id=p.organization_id ORDER BY p.created_at DESC LIMIT 100`);
    return rows;
  }

  async failedMail(): Promise<unknown[]> {
    const { rows } = await this.pool.query(`SELECT id,recipient,subject,attempts,last_error,created_at,(body<>'') AS resendable
      FROM email_outbox WHERE status='failed' ORDER BY created_at DESC LIMIT 100`);
    return rows;
  }

  resendMail(mailId: string, actorId: string): Promise<boolean> {
    return withTransaction(this.pool, async client => {
      const done = await client.query("UPDATE email_outbox SET status='pending',attempts=0,next_attempt_at=now(),last_error=NULL WHERE id=$1 AND status='failed' AND body<>'' RETURNING recipient,subject", [mailId]);
      if (!done.rowCount) return false;
      await audit(client, actorId, 'mail_resent', null, { mailId, recipient: done.rows[0].recipient, subject: done.rows[0].subject });
      return true;
    });
  }

  dismissMail(mailId: string, actorId: string): Promise<boolean> {
    return withTransaction(this.pool, async client => {
      const done = await client.query("DELETE FROM email_outbox WHERE id=$1 AND status='failed' RETURNING recipient,subject", [mailId]);
      if (!done.rowCount) return false;
      await audit(client, actorId, 'mail_dismissed', null, { mailId, recipient: done.rows[0].recipient, subject: done.rows[0].subject });
      return true;
    });
  }

  async audit(): Promise<unknown[]> {
    const { rows } = await this.pool.query(`SELECT a.id,a.action,a.organization_id,a.detail,a.created_at,u.email AS actor_email
      FROM admin_audit_log a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 100`);
    return rows;
  }
}
