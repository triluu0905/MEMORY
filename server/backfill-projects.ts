// Fill project_members and project_state for workspaces saved before per-project rights existed (D-27, P14).
// Idempotent: inserts only missing rows, never writes workspaces.data. Not run by server start; run it by hand
// (npm run backfill:projects) after a backup, or from tests.
import pg from 'pg';
import type { Pool } from 'pg';
import { flattenProjects, projectHash } from './project-tree.js';

export interface BackfillResult { workspaces: number; projects: number; membersAdded: number; statesAdded: number; skipped: number; }

/** Owner of existing projects: the personal workspace owner, or the earliest business admin. Null when none exists. */
async function defaultOwner(pool: Pool, id: string, kind: string, organizationId: string | null): Promise<string | null> {
  if (kind === 'personal') return id;
  const { rows } = await pool.query("SELECT user_id FROM organization_members WHERE organization_id=$1 AND role='admin' ORDER BY joined_at, user_id LIMIT 1", [organizationId]);
  return rows[0]?.user_id ?? null;
}

export async function runBackfill(pool: Pool): Promise<BackfillResult> {
  const result: BackfillResult = { workspaces: 0, projects: 0, membersAdded: 0, statesAdded: 0, skipped: 0 };
  const { rows: spaces } = await pool.query(
    'SELECT r.id, r.kind, r.organization_id, w.data FROM workspace_registry r JOIN workspaces w ON w.user_id = r.id ORDER BY r.created_at, r.id');
  for (const space of spaces) {
    result.workspaces++;
    const flat = flattenProjects((space.data as { projects?: unknown } | null)?.projects);
    result.projects += flat.length;
    const owner = await defaultOwner(pool, space.id, space.kind, space.organization_id);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const project of flat) {
        const state = await client.query(
          'INSERT INTO project_state(workspace_id,project_id,parent_id,hash) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
          [space.id, project.id, project.parentId, projectHash(project)]);
        result.statesAdded += state.rowCount ?? 0;
        if (!owner) { result.skipped++; continue; }
        const has = await client.query("SELECT 1 FROM project_members WHERE workspace_id=$1 AND project_id=$2 AND role='owner'", [space.id, project.id]);
        if (has.rowCount) continue;
        const member = await client.query(
          "INSERT INTO project_members(workspace_id,project_id,user_id,role) VALUES($1,$2,$3,'owner') ON CONFLICT DO NOTHING", [space.id, project.id, owner]);
        result.membersAdded += member.rowCount ?? 0;
      }
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
  return result;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  runBackfill(pool).then(result => { console.log(JSON.stringify(result)); return pool.end(); }).catch(error => { console.error(error); process.exit(1); });
}
