import { isDeepStrictEqual } from 'node:util';
import type pg from 'pg';
import { assembleWorkspace, type ChartRow, type ProjectRow, type WorkspaceRows } from '../project-rows.js';

// Reading and writing one workspace document as rows (D-70, specs/project-rows/TECH.md).

type Stored = { kind: 'shared' | 'project' | 'chart'; id: string; ref: string | null; place: string; hash: string; data: Record<string, unknown> };
export interface StoredWorkspace { data: unknown; revision: string; projects: ProjectRow[]; charts: ChartRow[]; }

/** One statement, so the three tables are always read at the same moment. */
export async function readWorkspace(db: pg.Pool | pg.PoolClient, workspaceId: string): Promise<StoredWorkspace | null> {
  const { rows } = await db.query<Stored>(`
    SELECT 'shared' AS kind, '' AS id, NULL AS ref, revision AS place, '' AS hash, data FROM workspaces WHERE user_id=$1
    UNION ALL SELECT 'project', id, parent_id, position, hash, data FROM projects WHERE workspace_id=$1
    UNION ALL SELECT 'chart', id, project_id, position, hash, data FROM charts WHERE workspace_id=$1`, [workspaceId]);
  const shared = rows.find(row => row.kind === 'shared');
  if (!shared) return null;
  const of = (kind: Stored['kind']) => rows.filter(row => row.kind === kind).map(row => ({ id: row.id, ref: row.ref, position: Number(row.place), data: row.data, hash: row.hash }));
  const projects = of('project').map(({ ref, ...row }) => ({ ...row, parentId: ref }));
  const charts = of('chart').map(({ ref, ...row }) => ({ ...row, projectId: ref }));
  return { data: assembleWorkspace({ rest: shared.data, projects, charts }), revision: String(shared.place), projects, charts };
}

type Row = { id: string; ref: string | null; position: number; data: Record<string, unknown>; hash: string };
/** Adds, rewrites and moves the rows that differ. `rev` counts content changes, not a new place in the list. Returns the ids that are gone. */
async function writeRows(client: pg.PoolClient, table: 'projects' | 'charts', workspaceId: string, before: Row[], after: Row[]): Promise<string[]> {
  const ref = table === 'projects' ? 'parent_id' : 'project_id';
  const stored = new Map(before.map(row => [row.id, row]));
  // The hash ignores a key named `children`, which a chart could carry, so the content is compared as well.
  const edited = after.filter(row => { const old = stored.get(row.id); return !old || old.hash !== row.hash || !isDeepStrictEqual(old.data, row.data); });
  const rewritten = new Set(edited.map(row => row.id));
  const moved = after.filter(row => { const old = stored.get(row.id); return old && !rewritten.has(row.id) && (old.position !== row.position || old.ref !== row.ref); });
  if (edited.length) {
    await client.query(`INSERT INTO ${table}(workspace_id,id,${ref},position,data,hash)
      SELECT $1, * FROM unnest($2::text[], $3::text[], $4::int[], $5::jsonb[], $6::text[])
      ON CONFLICT (workspace_id,id) DO UPDATE SET ${ref}=excluded.${ref}, position=excluded.position, data=excluded.data, hash=excluded.hash, rev=${table}.rev+1, updated_at=now()`,
    [workspaceId, edited.map(row => row.id), edited.map(row => row.ref), edited.map(row => row.position), edited.map(row => JSON.stringify(row.data)), edited.map(row => row.hash)]);
  }
  if (moved.length) {
    await client.query(`UPDATE ${table} t SET ${ref}=n.ref, position=n.position FROM unnest($2::text[], $3::text[], $4::int[]) AS n(id, ref, position) WHERE t.workspace_id=$1 AND t.id=n.id`,
      [workspaceId, moved.map(row => row.id), moved.map(row => row.ref), moved.map(row => row.position)]);
  }
  const kept = new Set(after.map(row => row.id));
  return before.filter(row => !kept.has(row.id)).map(row => row.id);
}

/** Runs inside the save transaction, after the workspaces row is locked. Rights of deleted projects go with them (ON DELETE CASCADE). */
export async function writeWorkspace(client: pg.PoolClient, workspaceId: string, before: StoredWorkspace | null, after: WorkspaceRows): Promise<void> {
  const project = ({ parentId, ...row }: ProjectRow): Row => ({ ...row, ref: parentId });
  const chart = ({ projectId, ...row }: ChartRow): Row => ({ ...row, ref: projectId });
  const goneProjects = await writeRows(client, 'projects', workspaceId, (before?.projects ?? []).map(project), after.projects.map(project));
  const goneCharts = await writeRows(client, 'charts', workspaceId, (before?.charts ?? []).map(chart), after.charts.map(chart));
  if (goneCharts.length) await client.query('DELETE FROM charts WHERE workspace_id=$1 AND id = ANY($2)', [workspaceId, goneCharts]);
  if (goneProjects.length) await client.query('DELETE FROM projects WHERE workspace_id=$1 AND id = ANY($2)', [workspaceId, goneProjects]);
}
