import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { withTransaction } from '../db.js';
import type { Account } from '../http.js';

export type ActivityType = 'member_joined' | 'member_left' | 'member_removed';
export type AcceptResult = { status: 'ok'; workspaceId: string; role: string } | { status: 'invalid' } | { status: 'wrong_email' };

/** Members, invitations and activity of personal workspaces. */
export interface MemberRepository {
  list(ownerId: string): Promise<unknown[]>;
  /** False when the member does not exist or is the owner. */
  remove(ownerId: string, userId: string): Promise<boolean>;
  addActivity(ownerId: string, actorId: string | null, type: ActivityType): Promise<void>;
  activities(ownerId: string): Promise<unknown[]>;
  invitations(ownerId: string): Promise<unknown[]>;
  /** Revokes earlier open invitations for the same email, then creates a new one valid for 7 days. */
  invite(ownerId: string, email: string, role: string, tokenHash: string, invitedBy: string): Promise<string>;
  accept(tokenHash: string, account: Account): Promise<AcceptResult>;
}

export class PgMemberRepository implements MemberRepository {
  constructor(private readonly pool: pg.Pool) {}
  async list(ownerId: string): Promise<unknown[]> {
    return (await this.pool.query(`SELECT m.user_id,m.role,m.joined_at,u.name,u.email
      FROM workspace_members m JOIN users u ON u.id=m.user_id WHERE m.workspace_owner_id=$1 ORDER BY m.joined_at`, [ownerId])).rows;
  }
  async remove(ownerId: string, userId: string): Promise<boolean> {
    const removed = await this.pool.query("DELETE FROM workspace_members WHERE workspace_owner_id=$1 AND user_id=$2 AND role <> 'owner' RETURNING user_id", [ownerId, userId]);
    return removed.rows.length > 0;
  }
  async addActivity(ownerId: string, actorId: string | null, type: ActivityType): Promise<void> {
    await this.pool.query('INSERT INTO workspace_activities(id,workspace_owner_id,actor_id,type) VALUES($1,$2,$3,$4)', [randomUUID(), ownerId, actorId, type]);
  }
  async activities(ownerId: string): Promise<unknown[]> {
    return (await this.pool.query(`SELECT a.type,a.created_at,u.name,u.email FROM workspace_activities a
      LEFT JOIN users u ON u.id=a.actor_id WHERE a.workspace_owner_id=$1 ORDER BY a.created_at DESC LIMIT 30`, [ownerId])).rows;
  }
  async invitations(ownerId: string): Promise<unknown[]> {
    return (await this.pool.query('SELECT id,email,role,expires_at,created_at FROM workspace_invitations WHERE workspace_owner_id=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC', [ownerId])).rows;
  }
  async invite(ownerId: string, email: string, role: string, tokenHash: string, invitedBy: string): Promise<string> {
    const id = randomUUID();
    await this.pool.query("UPDATE workspace_invitations SET revoked_at=now() WHERE workspace_owner_id=$1 AND email=$2 AND accepted_at IS NULL AND revoked_at IS NULL", [ownerId, email]);
    await this.pool.query("INSERT INTO workspace_invitations(id,workspace_owner_id,email,role,token_hash,invited_by,expires_at) VALUES($1,$2,$3,$4,$5,$6,now()+interval '7 days')", [id, ownerId, email, role, tokenHash, invitedBy]);
    return id;
  }
  async accept(tokenHash: string, account: Account): Promise<AcceptResult> {
    return withTransaction(this.pool, async (client): Promise<AcceptResult> => {
      const found = await client.query('SELECT * FROM workspace_invitations WHERE token_hash=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() FOR UPDATE', [tokenHash]);
      const invite = found.rows[0];
      if (!invite) return { status: 'invalid' };
      if (invite.email !== account.email) return { status: 'wrong_email' };
      await client.query('INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT(workspace_owner_id,user_id) DO UPDATE SET role=EXCLUDED.role', [invite.workspace_owner_id, account.id, invite.role]);
      await client.query('UPDATE workspace_invitations SET accepted_at=now() WHERE id=$1', [invite.id]);
      await client.query('INSERT INTO workspace_activities(id,workspace_owner_id,actor_id,type) VALUES($1,$2,$3,$4)', [randomUUID(), invite.workspace_owner_id, account.id, 'member_joined']);
      return { status: 'ok', workspaceId: invite.workspace_owner_id, role: invite.role };
    });
  }
}
