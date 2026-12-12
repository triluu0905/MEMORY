import { releaseProjects } from './project-release.js';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { withTransaction } from '../db.js';
import type { Account } from '../http.js';
import { enqueueMail } from '../outbox.js';
import { checkMailLimits, checkResend, INVITE_LIMITS, maskEmail, type MailUsage } from '../invitation-limits.js';

export type ActivityType = 'member_joined' | 'member_left' | 'member_removed';
export type LimitReason = 'workspace_hour' | 'workspace_day' | 'inviter_hour' | 'recipient_day' | 'resend_wait' | 'resend_max' | 'pending_full';
export type InviteResult = { status: 'ok'; id: string; mailed: boolean } | { status: 'limited'; reason: LimitReason; retryAfterSeconds: number } | { status: 'not_found' };
export type InvitePreview = { ownerName: string; inviterName: string; role: string; invitedEmailMasked: string; emailMatches: boolean; signedInEmail: string };
export type AcceptResult = { status: 'ok'; workspaceId: string; role: string } | { status: 'invalid' } | { status: 'wrong_email' };

/** Members, invitations and activity of personal workspaces. */
export interface MemberRepository {
  list(ownerId: string): Promise<unknown[]>;
  /** False when the member does not exist or is the owner. */
  remove(ownerId: string, userId: string): Promise<boolean>;
  addActivity(ownerId: string, actorId: string | null, type: ActivityType): Promise<void>;
  activities(ownerId: string): Promise<unknown[]>;
  invitations(ownerId: string): Promise<unknown[]>;
  invite(ownerId: string, email: string, role: string, tokenHash: string, invitedBy: string, options: { notify: boolean; message: string; link: string }): Promise<InviteResult>;
  resend(ownerId: string, inviteId: string, tokenHash: string, actorId: string, link: string): Promise<InviteResult>;
  revoke(ownerId: string, inviteId: string): Promise<boolean>;
  preview(tokenHash: string, account: Account): Promise<InvitePreview | null>;
  decline(tokenHash: string, account: Account): Promise<'ok' | 'invalid' | 'wrong_email'>;
  accept(tokenHash: string, account: Account): Promise<AcceptResult>;
  /** The open share link of a workspace, without its token (the token is only shown when created). */
  shareLink(ownerId: string): Promise<{ role: string; expires_at: string } | null>;
  /** Replaces any open link with a new one. */
  createShareLink(ownerId: string, role: string, tokenHash: string, createdBy: string, days: number): Promise<void>;
  revokeShareLink(ownerId: string): Promise<boolean>;
}

export const SHARE_LINK_DAYS = 7;

export class PgMemberRepository implements MemberRepository {
  constructor(private readonly pool: pg.Pool) {}
  async list(ownerId: string): Promise<unknown[]> {
    return (await this.pool.query(`SELECT m.user_id,m.role,m.joined_at,u.name,u.email
      FROM workspace_members m JOIN users u ON u.id=m.user_id WHERE m.workspace_owner_id=$1 ORDER BY m.joined_at`, [ownerId])).rows;
  }
  async remove(ownerId: string, userId: string): Promise<boolean> {
    return withTransaction(this.pool, async client => {
      const removed = await client.query("DELETE FROM workspace_members WHERE workspace_owner_id=$1 AND user_id=$2 AND role <> 'owner' RETURNING user_id", [ownerId, userId]);
      if (!removed.rows.length) return false;
      await releaseProjects(client, [ownerId], userId);
      return true;
    });
  }
  async addActivity(ownerId: string, actorId: string | null, type: ActivityType): Promise<void> {
    await this.pool.query('INSERT INTO workspace_activities(id,workspace_owner_id,actor_id,type) VALUES($1,$2,$3,$4)', [randomUUID(), ownerId, actorId, type]);
  }
  async activities(ownerId: string): Promise<unknown[]> {
    return (await this.pool.query(`SELECT a.type,a.created_at,u.name,u.email FROM workspace_activities a
      LEFT JOIN users u ON u.id=a.actor_id WHERE a.workspace_owner_id=$1 ORDER BY a.created_at DESC LIMIT 30`, [ownerId])).rows;
  }
  async invitations(ownerId: string): Promise<unknown[]> {
    return (await this.pool.query('SELECT id,email,role,expires_at,created_at,last_mail_at,resend_count,notify FROM workspace_invitations WHERE workspace_owner_id=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC', [ownerId])).rows;
  }
  /** Mail already queued for this workspace, this inviter and this recipient (times in ms), read from the outbox. */
  private async mailUsage(client: pg.PoolClient, ownerId: string, inviterId: string, email: string): Promise<MailUsage> {
    const rows = async (where: string, params: unknown[]): Promise<number[]> => (await client.query(`SELECT created_at FROM email_outbox WHERE ${where} AND created_at>now()-interval '1 day'`, params)).rows.map(r => new Date(r.created_at).getTime());
    return {
      workspace: await rows("dedupe_key LIKE $1", [`wsinv:${ownerId}:%`]),
      inviter: await rows("dedupe_key LIKE $1", [`wsinv:%:${inviterId}:%`]),
      recipient: await rows("dedupe_key LIKE 'wsinv:%' AND recipient=$1", [email])
    };
  }
  private async queueMail(client: pg.PoolClient, ownerId: string, inviterId: string, inviteId: string, count: number, email: string, role: string, message: string, link: string): Promise<void> {
    const names = (await client.query('SELECT (SELECT name FROM users WHERE id=$1) AS owner,(SELECT name FROM users WHERE id=$2) AS inviter', [ownerId, inviterId])).rows[0];
    await enqueueMail(client, `wsinv:${ownerId}:${inviterId}:${inviteId}:${count}`, { email }, 'workspace_invitation', { owner: names.owner ?? '', by: names.inviter ?? '', role: role === 'editor' ? 'có thể sửa' : 'chỉ xem', message, link });
  }
  async invite(ownerId: string, email: string, role: string, tokenHash: string, invitedBy: string, options: { notify: boolean; message: string; link: string }): Promise<InviteResult> {
    return withTransaction(this.pool, async (client): Promise<InviteResult> => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`wsinv:${ownerId}`]);
      const open = Number((await client.query('SELECT count(*) FROM workspace_invitations WHERE workspace_owner_id=$1 AND email<>$2 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now()', [ownerId, email])).rows[0].count);
      if (open >= INVITE_LIMITS.openPerWorkspace) return { status: 'limited', reason: 'pending_full', retryAfterSeconds: 0 };
      if (options.notify) {
        const limited = checkMailLimits(Date.now(), await this.mailUsage(client, ownerId, invitedBy, email));
        if (limited) return { status: 'limited', ...limited };
      }
      const id = randomUUID();
      await client.query('UPDATE workspace_invitations SET revoked_at=now() WHERE workspace_owner_id=$1 AND email=$2 AND accepted_at IS NULL AND revoked_at IS NULL', [ownerId, email]);
      await client.query("INSERT INTO workspace_invitations(id,workspace_owner_id,email,role,token_hash,invited_by,expires_at,message,notify,last_mail_at) VALUES($1,$2,$3,$4,$5,$6,now()+interval '7 days',$7,$8,CASE WHEN $8 THEN now() END)", [id, ownerId, email, role, tokenHash, invitedBy, options.message, options.notify]);
      if (options.notify) await this.queueMail(client, ownerId, invitedBy, id, 0, email, role, options.message, options.link);
      return { status: 'ok', id, mailed: options.notify };
    });
  }
  async resend(ownerId: string, inviteId: string, tokenHash: string, actorId: string, link: string): Promise<InviteResult> {
    return withTransaction(this.pool, async (client): Promise<InviteResult> => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`wsinv:${ownerId}`]);
      const invite = (await client.query('SELECT * FROM workspace_invitations WHERE id=$1 AND workspace_owner_id=$2 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() FOR UPDATE', [inviteId, ownerId])).rows[0];
      if (!invite) return { status: 'not_found' };
      const wait = checkResend(Date.now(), invite.last_mail_at ? new Date(invite.last_mail_at).getTime() : null, invite.resend_count);
      if (wait) return { status: 'limited', ...wait };
      const limited = checkMailLimits(Date.now(), await this.mailUsage(client, ownerId, actorId, invite.email));
      if (limited) return { status: 'limited', ...limited };
      const count = invite.resend_count + 1;
      await client.query("UPDATE workspace_invitations SET token_hash=$2,expires_at=now()+interval '7 days',resend_count=$3,last_mail_at=now(),notify=true WHERE id=$1", [inviteId, tokenHash, count]);
      await this.queueMail(client, ownerId, actorId, inviteId, count, invite.email, invite.role, invite.message, link);
      return { status: 'ok', id: inviteId, mailed: true };
    });
  }
  async revoke(ownerId: string, inviteId: string): Promise<boolean> {
    return ((await this.pool.query('UPDATE workspace_invitations SET revoked_at=now() WHERE id=$1 AND workspace_owner_id=$2 AND accepted_at IS NULL AND revoked_at IS NULL', [inviteId, ownerId])).rowCount ?? 0) > 0;
  }
  async preview(tokenHash: string, account: Account): Promise<InvitePreview | null> {
    const row = (await this.pool.query(`SELECT i.email,i.role,o.name AS owner_name,u.name AS inviter_name FROM workspace_invitations i
      JOIN users o ON o.id=i.workspace_owner_id LEFT JOIN users u ON u.id=i.invited_by
      WHERE i.token_hash=$1 AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>now()`, [tokenHash])).rows[0];
    if (!row) {
      const link = (await this.pool.query(`SELECT l.role,o.name AS owner_name,u.name AS inviter_name FROM workspace_share_links l
        JOIN users o ON o.id=l.workspace_owner_id LEFT JOIN users u ON u.id=l.created_by
        WHERE l.token_hash=$1 AND l.revoked_at IS NULL AND l.expires_at>now()`, [tokenHash])).rows[0];
      return link ? { ownerName: link.owner_name, inviterName: link.inviter_name ?? '', role: link.role, invitedEmailMasked: '', emailMatches: true, signedInEmail: account.email } : null;
    }
    return { ownerName: row.owner_name, inviterName: row.inviter_name ?? '', role: row.role, invitedEmailMasked: maskEmail(row.email), emailMatches: row.email === account.email, signedInEmail: account.email };
  }
  async decline(tokenHash: string, account: Account): Promise<'ok' | 'invalid' | 'wrong_email'> {
    const row = (await this.pool.query('SELECT id,email FROM workspace_invitations WHERE token_hash=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now()', [tokenHash])).rows[0];
    if (!row) return (await this.pool.query('SELECT 1 FROM workspace_share_links WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()', [tokenHash])).rows.length ? 'ok' : 'invalid';
    if (row.email !== account.email) return 'wrong_email';
    await this.pool.query('UPDATE workspace_invitations SET revoked_at=now() WHERE id=$1', [row.id]);
    return 'ok';
  }
  async accept(tokenHash: string, account: Account): Promise<AcceptResult> {
    return withTransaction(this.pool, async (client): Promise<AcceptResult> => {
      const found = await client.query('SELECT * FROM workspace_invitations WHERE token_hash=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() FOR UPDATE', [tokenHash]);
      const invite = found.rows[0];
      if (!invite) {
        const link = (await client.query('SELECT workspace_owner_id,role FROM workspace_share_links WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()', [tokenHash])).rows[0];
        if (!link) return { status: 'invalid' };
        // DO NOTHING: a link must never change the role of someone already in the workspace, the owner included.
        const added = await client.query('INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT(workspace_owner_id,user_id) DO NOTHING RETURNING role', [link.workspace_owner_id, account.id, link.role]);
        if (added.rows.length) await client.query('INSERT INTO workspace_activities(id,workspace_owner_id,actor_id,type) VALUES($1,$2,$3,$4)', [randomUUID(), link.workspace_owner_id, account.id, 'member_joined']);
        const current = (await client.query('SELECT role FROM workspace_members WHERE workspace_owner_id=$1 AND user_id=$2', [link.workspace_owner_id, account.id])).rows[0];
        return { status: 'ok', workspaceId: link.workspace_owner_id, role: current.role };
      }
      if (invite.email !== account.email) return { status: 'wrong_email' };
      await client.query('INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT(workspace_owner_id,user_id) DO UPDATE SET role=EXCLUDED.role', [invite.workspace_owner_id, account.id, invite.role]);
      await client.query('UPDATE workspace_invitations SET accepted_at=now() WHERE id=$1', [invite.id]);
      await client.query('INSERT INTO workspace_activities(id,workspace_owner_id,actor_id,type) VALUES($1,$2,$3,$4)', [randomUUID(), invite.workspace_owner_id, account.id, 'member_joined']);
      return { status: 'ok', workspaceId: invite.workspace_owner_id, role: invite.role };
    });
  }
  async shareLink(ownerId: string): Promise<{ role: string; expires_at: string } | null> {
    return (await this.pool.query('SELECT role,expires_at FROM workspace_share_links WHERE workspace_owner_id=$1 AND revoked_at IS NULL AND expires_at>now()', [ownerId])).rows[0] ?? null;
  }
  async createShareLink(ownerId: string, role: string, tokenHash: string, createdBy: string, days: number): Promise<void> {
    await withTransaction(this.pool, async client => {
      await client.query('UPDATE workspace_share_links SET revoked_at=now() WHERE workspace_owner_id=$1 AND revoked_at IS NULL', [ownerId]);
      await client.query("INSERT INTO workspace_share_links(id,workspace_owner_id,role,token_hash,created_by,expires_at) VALUES($1,$2,$3,$4,$5,now()+($6 * interval '1 day'))", [randomUUID(), ownerId, role, tokenHash, createdBy, days]);
    });
  }
  async revokeShareLink(ownerId: string): Promise<boolean> {
    return ((await this.pool.query('UPDATE workspace_share_links SET revoked_at=now() WHERE workspace_owner_id=$1 AND revoked_at IS NULL', [ownerId])).rowCount ?? 0) > 0;
  }
}
