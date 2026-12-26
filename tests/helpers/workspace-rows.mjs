import { readFile } from 'node:fs/promises';
import { assembleWorkspace, splitWorkspace } from '../../dist-server/server/project-rows.js';
import { runSplit } from '../../dist-server/server/split-projects.js';

// Documents live in three tables (specs/project-rows/TECH.md). Suites that seed or inspect them directly go through here.

/** Creates the tables on a disposable database, or moves its leftover documents into rows. */
export async function prepareRows(pool) {
  await pool.query(await readFile(new URL('../../server/schema.sql', import.meta.url), 'utf8'));
  await runSplit(pool);
}
/** Stores a document the way a saved workspace looks, without going through the server. */
export async function putDocument(pool, workspaceId, document, revision = 1) {
  const { rest, projects, charts, problems } = splitWorkspace(document);
  if (problems.length) throw new Error(problems.join('; '));
  await pool.query('INSERT INTO workspaces(user_id,data,revision) VALUES($1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET data=$2, revision=$3', [workspaceId, JSON.stringify(rest), revision]);
  await pool.query('DELETE FROM charts WHERE workspace_id=$1', [workspaceId]);
  await pool.query('DELETE FROM projects WHERE workspace_id=$1', [workspaceId]);
  for (const p of projects) await pool.query('INSERT INTO projects(workspace_id,id,parent_id,position,data,hash) VALUES($1,$2,$3,$4,$5,$6)', [workspaceId, p.id, p.parentId, p.position, JSON.stringify(p.data), p.hash]);
  for (const c of charts) await pool.query('INSERT INTO charts(workspace_id,id,project_id,position,data,hash) VALUES($1,$2,$3,$4,$5,$6)', [workspaceId, c.id, c.projectId, c.position, JSON.stringify(c.data), c.hash]);
}
/** The whole document and its revision, read straight from the tables. */
export async function readDocument(pool, workspaceId) {
  const shared = (await pool.query('SELECT data, revision FROM workspaces WHERE user_id=$1', [workspaceId])).rows[0];
  if (!shared) return undefined;
  const projects = (await pool.query('SELECT id, parent_id AS "parentId", position, data FROM projects WHERE workspace_id=$1', [workspaceId])).rows;
  const charts = (await pool.query('SELECT id, position, data FROM charts WHERE workspace_id=$1', [workspaceId])).rows;
  return { data: assembleWorkspace({ rest: shared.data, projects, charts }), revision: shared.revision };
}
/** Changes when any column of any row of the workspace changes: proof that a refused save wrote nothing. */
export async function fingerprint(pool, workspaceId) {
  const out = {};
  for (const [table, key] of [['workspaces', 'user_id'], ['projects', 'workspace_id'], ['charts', 'workspace_id'], ['project_members', 'workspace_id'], ['project_follows', 'workspace_id'], ['project_access_requests', 'workspace_id'], ['project_changes', 'workspace_id'], ['sample_history', 'workspace_owner_id']])
    out[table] = (await pool.query(`SELECT count(*)::int AS n, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM ${table} x WHERE ${key}=$1`, [workspaceId])).rows[0];
  return out;
}
