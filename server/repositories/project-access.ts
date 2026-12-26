import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { isMissingReference, isUnique, withTransaction } from '../db.js';
import { closeBatches, recordChanges } from '../project-changes.js';

export type MemberRow = { project_id: string; user_id: string; name: string; role: 'owner' | 'editor' };
export type RequestRow = { id: string; project_id: string; requester_id: string; requester_name: string; status: string; created_at: string };
export type GrantOutcome = 'ok' | 'last_owner' | 'missing';

/** SQL for project grants, access requests, follows and their notifications. Authorization lives in the route. */
export class ProjectAccessRepository {
  constructor(private readonly pool: pg.Pool) {}

  async members(workspaceId: string, projectIds: string[] | null): Promise<MemberRow[]> {
    const { rows } = await this.pool.query<MemberRow>(`SELECT pm.project_id, pm.user_id, u.name, pm.role FROM project_members pm JOIN users u ON u.id=pm.user_id
      WHERE pm.workspace_id=$1 AND ($2::text[] IS NULL OR pm.project_id = ANY($2)) ORDER BY pm.project_id, pm.role DESC, u.name`, [workspaceId, projectIds]);
    return rows;
  }
  /** Who may be granted: a workspace member who is not a viewer, or a business admin. Null when the person is not in the workspace. */
  async grantee(workspaceId: string, userId: string): Promise<'ok' | 'viewer' | null> {
    const { rows } = await this.pool.query<{ wm: string | null; om: string | null }>(`SELECT wm.role AS wm, om.role AS om FROM workspace_registry r
      LEFT JOIN workspace_members wm ON wm.workspace_owner_id=r.id AND wm.user_id=$2
      LEFT JOIN organization_members om ON om.organization_id=r.organization_id AND om.user_id=$2 AND om.role='admin' WHERE r.id=$1`, [workspaceId, userId]);
    const row = rows[0];
    if (!row || (!row.wm && !row.om)) return null;
    return row.om || row.wm !== 'viewer' ? 'ok' : 'viewer';
  }
  /** False when the project is gone. Holds the project until commit. Always taken before any lock on its rights: a save deletes in that order too, so the two cannot block each other. */
  private async hold(client: pg.PoolClient, workspaceId: string, projectId: string): Promise<boolean> {
    return ((await client.query('SELECT 1 FROM projects WHERE workspace_id=$1 AND id=$2 FOR KEY SHARE', [workspaceId, projectId])).rowCount ?? 0) > 0;
  }
  /** Set a person's direct role on a project: owner, editor or none. A project may have several owners; its last owner cannot be demoted or removed. */
  setRole(workspaceId: string, projectId: string, userId: string, role: 'owner' | 'editor' | 'none', actorId: string): Promise<GrantOutcome> {
    return withTransaction(this.pool, async (client): Promise<GrantOutcome> => {
      if (!await this.hold(client, workspaceId, projectId)) return 'missing';
      const owners = (await client.query<{ user_id: string }>("SELECT user_id FROM project_members WHERE workspace_id=$1 AND project_id=$2 AND role='owner' FOR UPDATE", [workspaceId, projectId])).rows.map(row => row.user_id);
      const isOwner = owners.includes(userId);
      if (role !== 'owner' && isOwner && owners.length === 1) return 'last_owner';
      if (role === 'none') {
        await client.query('DELETE FROM project_members WHERE workspace_id=$1 AND project_id=$2 AND user_id=$3', [workspaceId, projectId, userId]);
        return 'ok';
      }
      const upsert = () => client.query(`INSERT INTO project_members(workspace_id,project_id,user_id,role,granted_by) VALUES($1,$2,$3,$4,$5)
        ON CONFLICT (workspace_id,project_id,user_id) DO UPDATE SET role=$4, granted_by=$5`, [workspaceId, projectId, userId, role, actorId]);
      if (role === 'owner' && owners.length && !isOwner) {
        // Before the one-owner index is dropped (D-27 step 6) a second owner row is refused: then ownership moves instead.
        await client.query('SAVEPOINT own');
        try { await upsert(); return 'ok'; } catch (error) {
          if (!isUnique(error)) throw error;
          await client.query('ROLLBACK TO SAVEPOINT own');
          await client.query("UPDATE project_members SET role='editor' WHERE workspace_id=$1 AND project_id=$2 AND role='owner'", [workspaceId, projectId]);
        }
      }
      await upsert();
      return 'ok';
    });
  }

  /** Owners per project, in name order. */
  async ownersOf(workspaceId: string, projectIds: string[]): Promise<Map<string, string[]>> {
    const { rows } = await this.pool.query<{ project_id: string; user_id: string }>("SELECT pm.project_id, pm.user_id FROM project_members pm JOIN users u ON u.id=pm.user_id WHERE pm.workspace_id=$1 AND pm.role='owner' AND pm.project_id = ANY($2) ORDER BY u.name, pm.user_id", [workspaceId, projectIds]);
    const map = new Map<string, string[]>();
    for (const row of rows) map.set(row.project_id, [...(map.get(row.project_id) ?? []), row.user_id]);
    return map;
  }
  /** The person who stands in for a missing owner: the workspace owner (personal) or the earliest admin (business). */
  async fallbackOwner(workspaceId: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ id: string | null }>(`SELECT CASE WHEN r.kind='personal' THEN r.id ELSE
      (SELECT om.user_id FROM organization_members om WHERE om.organization_id=r.organization_id AND om.role='admin' ORDER BY om.joined_at, om.user_id LIMIT 1) END AS id FROM workspace_registry r WHERE r.id=$1`, [workspaceId]);
    return rows[0]?.id ?? null;
  }

  async requestsInLastHour(workspaceId: string, userId: string): Promise<number> {
    const { rows } = await this.pool.query("SELECT count(*)::int AS n FROM project_access_requests WHERE workspace_id=$1 AND requester_id=$2 AND created_at > now() - interval '1 hour'", [workspaceId, userId]);
    return rows[0].n;
  }
  async pendingCount(workspaceId: string, userId: string): Promise<number> {
    const { rows } = await this.pool.query("SELECT count(*)::int AS n FROM project_access_requests WHERE workspace_id=$1 AND requester_id=$2 AND status='pending'", [workspaceId, userId]);
    return rows[0].n;
  }
  /** One pending request per (person, project). Also notifies the owner in the same transaction. */
  createRequest(workspaceId: string, projectId: string, projectName: string, requester: { id: string; name: string }, recipientId: string): Promise<{ id: string } | 'duplicate' | 'missing'> {
    return withTransaction(this.pool, async client => {
      if (!await this.hold(client, workspaceId, projectId)) return 'missing' as const;
      const id = randomUUID();
      try {
        await client.query('SAVEPOINT r');
        await client.query('INSERT INTO project_access_requests(id,workspace_id,project_id,requester_id) VALUES($1,$2,$3,$4)', [id, workspaceId, projectId, requester.id]);
      } catch (error) {
        if (!isUnique(error)) throw error;
        await client.query('ROLLBACK TO SAVEPOINT r');
        return 'duplicate' as const;
      }
      await client.query("INSERT INTO notifications(id,user_id,kind,payload) VALUES($1,$2,'access_request',$3::jsonb)",
        [randomUUID(), recipientId, JSON.stringify({ workspaceId, requestId: id, projectId, projectName, requesterId: requester.id, requesterName: requester.name })]);
      return { id };
    });
  }
  async request(workspaceId: string, id: string): Promise<{ project_id: string; requester_id: string; status: string } | null> {
    const { rows } = await this.pool.query('SELECT project_id, requester_id, status FROM project_access_requests WHERE id=$1 AND workspace_id=$2', [id, workspaceId]);
    return rows[0] ?? null;
  }
  /** Decide a pending request. Approval creates the editor row unless the person already holds a row. */
  decide(workspaceId: string, id: string, approve: boolean, deciderId: string): Promise<'ok' | 'gone' | 'missing'> {
    return withTransaction(this.pool, async (client): Promise<'ok' | 'gone' | 'missing'> => {
      const asked = await client.query<{ project_id: string }>('SELECT project_id FROM project_access_requests WHERE id=$1 AND workspace_id=$2', [id, workspaceId]);
      if (!asked.rows[0] || !await this.hold(client, workspaceId, asked.rows[0].project_id)) return 'missing';
      const found = await client.query<{ project_id: string; requester_id: string }>("SELECT project_id, requester_id FROM project_access_requests WHERE id=$1 AND workspace_id=$2 AND status='pending' FOR UPDATE", [id, workspaceId]);
      const row = found.rows[0];
      if (!row) return 'gone';
      await client.query('UPDATE project_access_requests SET status=$2, decided_by=$3 WHERE id=$1', [id, approve ? 'approved' : 'rejected', deciderId]);
      if (approve) await client.query("INSERT INTO project_members(workspace_id,project_id,user_id,role,granted_by) VALUES($1,$2,$3,'editor',$4) ON CONFLICT DO NOTHING", [workspaceId, row.project_id, row.requester_id, deciderId]);
      return 'ok';
    });
  }
  async requests(workspaceId: string): Promise<RequestRow[]> {
    const { rows } = await this.pool.query<RequestRow>(`SELECT q.id, q.project_id, q.requester_id, u.name AS requester_name, q.status, q.created_at FROM project_access_requests q
      JOIN users u ON u.id=q.requester_id WHERE q.workspace_id=$1 AND q.status='pending' ORDER BY q.created_at`, [workspaceId]);
    return rows;
  }

  async follow(workspaceId: string, projectId: string, userId: string, on: boolean): Promise<'ok' | 'missing'> {
    try {
      if (on) await this.pool.query('INSERT INTO project_follows(workspace_id,project_id,user_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [workspaceId, projectId, userId]);
      else await this.pool.query('DELETE FROM project_follows WHERE workspace_id=$1 AND project_id=$2 AND user_id=$3', [workspaceId, projectId, userId]);
      return 'ok';
    } catch (error) { if (isMissingReference(error)) return 'missing'; throw error; }
  }
  async follows(workspaceId: string, userId: string): Promise<string[]> {
    const { rows } = await this.pool.query<{ project_id: string }>('SELECT project_id FROM project_follows WHERE workspace_id=$1 AND user_id=$2', [workspaceId, userId]);
    return rows.map(row => row.project_id);
  }

  /** Best effort: a failure here must never undo a save that already succeeded (P17). */
  async recordChanges(workspaceId: string, actorId: string, before: unknown, after: unknown, projectIds: string[]): Promise<void> {
    try { await recordChanges(this.pool, workspaceId, actorId, before, after, projectIds); }
    catch (error) { console.error('Could not record project changes:', error); }
  }
  async closeBatchesFor(actorId: string): Promise<void> {
    try { await closeBatches(this.pool, { actorId }); } catch (error) { console.error('Could not close change batches:', error); }
  }
  async notifications(userId: string): Promise<{ items: unknown[]; unread: number }> {
    const list = await this.pool.query('SELECT id, kind, payload, created_at, read_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC, id DESC LIMIT 50', [userId]);
    const unread = await this.pool.query('SELECT count(*)::int AS n FROM notifications WHERE user_id=$1 AND read_at IS NULL', [userId]);
    return { items: list.rows, unread: unread.rows[0].n };
  }
  async markRead(userId: string, ids: string[] | null): Promise<void> {
    await this.pool.query('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL AND ($2::uuid[] IS NULL OR id = ANY($2))', [userId, ids]);
  }
}
