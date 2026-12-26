import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { withTransaction } from './db.js';
import { canonicalHash, flattenProjects } from './project-tree.js';

// D-27 FR-PA-08 / P28: saves by other people are recorded, then folded into one notification per work session
// (person, project). A session closes after IDLE_MS of silence, after MAX_MS, on logout, or on a pagehide signal.
export const IDLE_MS = 15 * 60_000;
export const MAX_MS = 2 * 60 * 60_000;
export type Part = 'samples' | 'processes' | 'flowchart' | 'files' | 'details';
type Own = Record<string, unknown>;
const differs = (a: unknown, b: unknown) => canonicalHash({ v: a ?? null }) !== canonicalHash({ v: b ?? null });

/** Which parts of a project changed between two copies. Pure. */
export function changedParts(before: Own | null, after: Own): Part[] {
  const parts = new Set<Part>();
  for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after)])) {
    // `trash` moves with a deleted or restored item, which the samples and processes parts already report (trash T14).
    if (key === 'id' || key === 'children' || key === 'trash' || !differs(before?.[key], after[key])) continue;
    if (key === 'processes') parts.add('processes');
    else if (key !== 'samples') parts.add('details');
    else {
      const was = new Map(((before?.samples as Own[] | undefined) ?? []).map(sample => [sample.id, sample]));
      const now = new Map(((after.samples as Own[] | undefined) ?? []).map(sample => [sample.id, sample]));
      for (const id of new Set([...was.keys(), ...now.keys()])) {
        const a = was.get(id) ?? {}, b = now.get(id) ?? {};
        for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
          if (!differs(a[field], b[field])) continue;
          parts.add(/flow/i.test(field) ? 'flowchart' : /file|attach|image|photo/i.test(field) ? 'files' : 'samples');
        }
      }
    }
  }
  return [...parts];
}

/** One recorded row per project that changed in this save. Best effort: the caller already saved successfully (P17). */
export async function recordChanges(pool: pg.Pool, workspaceId: string, actorId: string, before: unknown, after: unknown, projectIds: string[]): Promise<void> {
  if (!projectIds.length) return;
  const old = new Map(flattenProjects((before as { projects?: unknown } | null)?.projects).map(project => [project.id, project.own]));
  const now = new Map(flattenProjects((after as { projects?: unknown } | null)?.projects).map(project => [project.id, project.own]));
  for (const id of projectIds) {
    const own = now.get(id);
    if (!own) continue;
    const parts = changedParts(old.get(id) ?? null, own);
    await pool.query('INSERT INTO project_changes(workspace_id,project_id,actor_id,parts) VALUES($1,$2,$3,$4)', [workspaceId, id, actorId, parts]);
  }
}

type Open = { id: string; workspace_id: string; project_id: string; actor_id: string | null; saved_at: Date; parts: string[] };

/**
 * Close every work session that is due and write one notification per session to the project owner.
 * Rows are locked, marked and notified in one transaction, so running it twice or after a restart sends each batch once.
 * `actorId` closes that person's open sessions now (logout, pagehide). `now` lets tests use a fake clock.
 */
export function closeBatches(pool: pg.Pool, options: { now?: Date; actorId?: string } = {}): Promise<number> {
  const now = options.now ?? new Date();
  return withTransaction(pool, async client => {
    const { rows } = await client.query<Open>(`SELECT id, workspace_id, project_id, actor_id, saved_at, parts FROM project_changes
      WHERE batch_id IS NULL AND ($1::uuid IS NULL OR actor_id=$1) ORDER BY workspace_id, project_id, actor_id, saved_at, id FOR UPDATE SKIP LOCKED`, [options.actorId ?? null]);
    const groups = new Map<string, Open[]>();
    for (const row of rows) { const key = `${row.workspace_id}|${row.project_id}|${row.actor_id}`; (groups.get(key) ?? groups.set(key, []).get(key)!).push(row); }
    let sent = 0;
    for (const list of groups.values()) {
      let rest = list;
      while (rest.length) {
        const end = rest[0]!.saved_at.getTime() + MAX_MS;
        const inside = rest.filter(row => row.saved_at.getTime() <= end);
        const last = inside.at(-1)!.saved_at.getTime();
        const due = Boolean(options.actorId) || inside.length < rest.length || now.getTime() >= end || now.getTime() - last >= IDLE_MS;
        if (!due) break;
        rest = rest.slice(inside.length);
        if (await closeOne(client, inside)) sent += 1;
      }
    }
    return sent;
  });
}

async function closeOne(client: pg.PoolClient, rows: Open[]): Promise<boolean> {
  const first = rows[0]!, batchId = randomUUID();
  await client.query('UPDATE project_changes SET batch_id=$2 WHERE id = ANY($1)', [rows.map(row => row.id), batchId]);
  if (!first.actor_id) return false;
  // The project and everything above it, nearest first. Empty when the project is gone.
  const { rows: line } = await client.query<{ id: string; name: string | null }>(`WITH RECURSIVE line AS (
      SELECT id, parent_id, data->>'name' AS name, 0 AS up FROM projects WHERE workspace_id=$1 AND id=$2
      UNION ALL SELECT p.id, p.parent_id, p.data->>'name', line.up+1 FROM line JOIN projects p ON p.workspace_id=$1 AND p.id=line.parent_id
    ) SELECT id, name FROM line ORDER BY up`, [first.workspace_id, first.project_id]);
  if (!line.length) return false;
  const chain = line.map(project => project.id);
  const owners = await client.query<{ project_id: string; user_id: string }>("SELECT project_id, user_id FROM project_members WHERE workspace_id=$1 AND role='owner' AND project_id = ANY($2)", [first.workspace_id, chain]);
  let recipient: string | null = null;
  for (const id of chain) { recipient = owners.rows.find(row => row.project_id === id)?.user_id ?? null; if (recipient) break; }
  if (!recipient) {
    const fallback = await client.query<{ id: string | null }>(`SELECT CASE WHEN r.kind='personal' THEN r.id ELSE (SELECT om.user_id FROM organization_members om WHERE om.organization_id=r.organization_id AND om.role='admin' ORDER BY om.joined_at, om.user_id LIMIT 1) END AS id FROM workspace_registry r WHERE r.id=$1`, [first.workspace_id]);
    recipient = fallback.rows[0]?.id ?? null;
  }
  if (!recipient || recipient === first.actor_id) return false;
  const actor = await client.query<{ name: string }>('SELECT name FROM users WHERE id=$1', [first.actor_id]);
  const parts = [...new Set(rows.flatMap(row => row.parts))];
  await client.query("INSERT INTO notifications(id,user_id,kind,payload) VALUES($1,$2,'project_changes_batch',$3::jsonb)", [randomUUID(), recipient, JSON.stringify({
    workspaceId: first.workspace_id, projectId: first.project_id, projectName: line[0]!.name ?? first.project_id,
    actorId: first.actor_id, actorName: actor.rows[0]?.name ?? '', saves: rows.length, parts, from: first.saved_at, to: rows.at(-1)!.saved_at, batchId
  })]);
  return true;
}
