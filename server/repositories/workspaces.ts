import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { withTransaction, isUnique } from '../db.js';
import { diffSamples } from '../sample-history.js';
import type { Role } from '../http.js';
import type { ProjectRole, ProjectSync } from '../project-access.js';

export type AccessRow = { kind: 'personal' | 'business'; organization_id: string | null; organization_status: 'active' | 'suspended' | null; org_role: string | null; workspace_role: Role | null };
export type SaveResult = { conflict: true } | { conflict: false; revision: string };

/** Workspace data, listings and per-sample history. */
export interface WorkspaceRepository {
  ensurePersonal(userId: string): Promise<void>;
  accessRow(workspaceId: string, userId: string): Promise<AccessRow | null>;
  listPersonal(userId: string): Promise<unknown[]>;
  listBusiness(userId: string): Promise<unknown[]>;
  load(ownerId: string): Promise<{ data: unknown; revision: string } | null>;
  sampleHistory(ownerId: string, sampleId: string): Promise<unknown[]>;
  /** Names only (no email): who can be picked as a step owner. Workspace members plus the business admins. */
  people(workspaceId: string, organizationId: string | null): Promise<{ id: string; name: string }[]>;
  /** Optimistic save: a stale revision or a concurrent first insert returns `conflict`. */
  save(ownerId: string, revision: number, data: unknown, actor: { id: string; name: string }, sync?: ProjectSync): Promise<SaveResult>;
  /** The user's own rows in project_members for one workspace. */
  projectRoles(workspaceId: string, userId: string): Promise<Map<string, ProjectRole>>;
}

export class PgWorkspaceRepository implements WorkspaceRepository {
  constructor(private readonly pool: pg.Pool) {}
  async people(workspaceId: string, organizationId: string | null): Promise<{ id: string; name: string }[]> {
    const { rows } = await this.pool.query<{ id: string; name: string }>(`SELECT u.id, u.name FROM users u WHERE u.id IN (
        SELECT user_id FROM workspace_members WHERE workspace_owner_id=$1
        UNION SELECT user_id FROM organization_members WHERE organization_id=$2 AND role='admin') ORDER BY u.name, u.id`, [workspaceId, organizationId]);
    return rows;
  }
  async ensurePersonal(userId: string): Promise<void> {
    await this.pool.query("INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$1,'owner') ON CONFLICT (workspace_owner_id,user_id) DO NOTHING", [userId]);
  }
  async accessRow(workspaceId: string, userId: string): Promise<AccessRow | null> {
    const { rows } = await this.pool.query<AccessRow>(`SELECT r.kind, r.organization_id, o.status AS organization_status,
        om.role AS org_role, wm.role AS workspace_role
      FROM workspace_registry r
      LEFT JOIN organizations o ON o.id=r.organization_id
      LEFT JOIN organization_members om ON om.organization_id=r.organization_id AND om.user_id=$2
      LEFT JOIN workspace_members wm ON wm.workspace_owner_id=r.id AND wm.user_id=$2
      WHERE r.id=$1`, [workspaceId, userId]);
    return rows[0] ?? null;
  }
  async listPersonal(userId: string): Promise<unknown[]> {
    return (await this.pool.query(`SELECT m.workspace_owner_id AS id,m.role,u.name,u.email
      FROM workspace_members m JOIN users u ON u.id=m.workspace_owner_id
      WHERE m.user_id=$1 ORDER BY (m.workspace_owner_id=$1) DESC,u.name`, [userId])).rows;
  }
  async listBusiness(userId: string): Promise<unknown[]> {
    return (await this.pool.query(`SELECT r.id,r.name,r.slug,s.slug AS org_slug,o.name AS org_name,
        CASE WHEN om.role='admin' THEN 'editor' ELSE wm.role END AS role
      FROM organization_members om
      JOIN organizations o ON o.id=om.organization_id
      JOIN organization_slugs s ON s.organization_id=o.id AND s.kind='current'
      JOIN workspace_registry r ON r.organization_id=o.id
      LEFT JOIN workspace_members wm ON wm.workspace_owner_id=r.id AND wm.user_id=om.user_id
      WHERE om.user_id=$1 AND (om.role='admin' OR wm.user_id IS NOT NULL)
      ORDER BY o.name,r.created_at`, [userId])).rows;
  }
  async load(ownerId: string): Promise<{ data: unknown; revision: string } | null> {
    const { rows } = await this.pool.query('SELECT data,revision FROM workspaces WHERE user_id=$1', [ownerId]);
    return rows[0] ? { data: rows[0].data, revision: String(rows[0].revision) } : null;
  }
  async sampleHistory(ownerId: string, sampleId: string): Promise<unknown[]> {
    return (await this.pool.query(`SELECT id,sample_code,actor_id,actor_name,type,changes,created_at
      FROM sample_history WHERE workspace_owner_id=$1 AND sample_id=$2
      ORDER BY created_at DESC,id DESC`, [ownerId, sampleId])).rows;
  }
  async projectRoles(workspaceId: string, userId: string): Promise<Map<string, ProjectRole>> {
    const { rows } = await this.pool.query<{ project_id: string; role: ProjectRole }>('SELECT project_id, role FROM project_members WHERE workspace_id=$1 AND user_id=$2', [workspaceId, userId]);
    return new Map(rows.map(row => [row.project_id, row.role]));
  }
  async save(ownerId: string, revision: number, data: unknown, actor: { id: string; name: string }, sync?: ProjectSync): Promise<SaveResult> {
    try {
      return await withTransaction(this.pool, async (client): Promise<SaveResult> => {
        const current = await client.query('SELECT data,revision FROM workspaces WHERE user_id=$1 FOR UPDATE', [ownerId]);
        if (Number(current.rows[0]?.revision || 0) !== revision || (!current.rows.length && revision !== 0)) return { conflict: true };
        const json = JSON.stringify(data);
        const next = current.rows.length
          ? await client.query('UPDATE workspaces SET data=$2::jsonb,revision=revision+1,updated_at=now() WHERE user_id=$1 RETURNING revision', [ownerId, json])
          : await client.query('INSERT INTO workspaces(user_id,data,revision) VALUES($1,$2::jsonb,1) RETURNING revision', [ownerId, json]);
        for (const change of diffSamples(current.rows[0]?.data, data)) {
          await client.query(`INSERT INTO sample_history(id,workspace_owner_id,sample_id,sample_code,actor_id,actor_name,type,changes)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`, [randomUUID(), ownerId, change.sampleId, change.sampleCode, actor.id, actor.name, change.type, JSON.stringify(change.changes)]);
        }
        if (sync) await this.syncProjects(client, ownerId, actor.id, sync);
        return { conflict: false, revision: String(next.rows[0].revision) };
      });
    } catch (error) {
      if (isUnique(error)) return { conflict: true };
      throw error;
    }
  }
  /** Keep project_state and project_members in step with the blob just written. Same transaction as the save. */
  private async syncProjects(client: pg.PoolClient, workspaceId: string, actorId: string, sync: ProjectSync): Promise<void> {
    for (const project of sync.upsert) {
      await client.query(`INSERT INTO project_state(workspace_id,project_id,parent_id,hash) VALUES($1,$2,$3,$4)
        ON CONFLICT (workspace_id,project_id) DO UPDATE SET parent_id=$3,hash=$4,rev=project_state.rev+1,updated_at=now()`, [workspaceId, project.id, project.parentId, project.hash]);
    }
    for (const id of sync.created) {
      await client.query("INSERT INTO project_members(workspace_id,project_id,user_id,role) VALUES($1,$2,$3,'owner') ON CONFLICT DO NOTHING", [workspaceId, id, actorId]);
    }
    if (sync.remove.length) {
      await client.query('DELETE FROM project_members WHERE workspace_id=$1 AND project_id = ANY($2)', [workspaceId, sync.remove]);
      await client.query('DELETE FROM project_state WHERE workspace_id=$1 AND project_id = ANY($2)', [workspaceId, sync.remove]);
    }
  }
}
