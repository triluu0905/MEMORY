// Move projects and charts out of workspaces.data into rows, or back (D-70, specs/project-rows/TECH.md step 2).
// Run by hand with the server stopped, after a proven backup: npm run split:projects [-- --run | -- --reverse]
// Without a flag it only reports. Everything happens in one transaction: any difference undoes all of it.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import pg from 'pg';
import type { Pool, PoolClient } from 'pg';
import { withTransaction } from './db.js';
import { assembleWorkspace, splitWorkspace, type SplitResult } from './project-rows.js';

const sql = (name: string) => readFile(resolve(import.meta.dirname, '../../server/project-rows', name), 'utf8');
const RIGHTS = ['project_members', 'project_follows', 'project_access_requests'];

export interface SplitReport {
  state: 'whole' | 'split';
  documents: number; projects: number; charts: number;
  problems: string[]; notes: string[];
}
export class SplitStopped extends Error {
  constructor(readonly problems: string[]) { super(`Dừng, không đổi gì:\n- ${problems.join('\n- ')}`); }
}

async function exists(client: PoolClient, table: string): Promise<boolean> {
  return (await client.query('SELECT to_regclass($1) IS NOT NULL AS yes', [`public.${table}`])).rows[0].yes;
}
async function isSplit(client: PoolClient): Promise<boolean> {
  return ((await client.query("SELECT 1 FROM pg_constraint WHERE conname='workspaces_split_check'")).rowCount ?? 0) > 0;
}

/** Reads every document and says what splitting would do. Writes nothing. */
async function inspect(client: PoolClient): Promise<{ report: SplitReport; parts: Map<string, SplitResult> }> {
  const parts = new Map<string, SplitResult>();
  const report: SplitReport = { state: 'whole', documents: 0, projects: 0, charts: 0, problems: [], notes: [] };
  const { rows } = await client.query('SELECT w.user_id, w.data, r.id IS NOT NULL AS registered FROM workspaces w LEFT JOIN workspace_registry r ON r.id=w.user_id ORDER BY w.user_id');
  const known = new Set<string>();
  for (const row of rows) {
    const part = splitWorkspace(row.data);
    parts.set(row.user_id, part);
    report.documents += 1;
    report.projects += part.projects.length;
    report.charts += part.charts.length;
    for (const project of part.projects) known.add(`${row.user_id} ${project.id}`);
    if (!row.registered) report.problems.push(`${row.user_id}: không có trong workspace_registry`);
    for (const problem of part.problems) report.problems.push(`${row.user_id}: ${problem}`);
    for (const id of part.detachedCharts) report.notes.push(`${row.user_id}: biểu đồ "${id}" gắn với dự án đã xóa, để trống liên kết`);
  }
  // A broken document has no project rows here, so its rights would all look orphaned: report its own problem first.
  if (!report.problems.length) {
    for (const table of RIGHTS) {
      const refs = await client.query(`SELECT workspace_id, project_id, count(*)::int AS n FROM ${table} GROUP BY 1, 2 ORDER BY 1, 2`);
      for (const ref of refs.rows) if (!known.has(`${ref.workspace_id} ${ref.project_id}`)) report.problems.push(`${ref.workspace_id}: ${table} có ${ref.n} dòng trỏ tới dự án không có "${ref.project_id}"`);
    }
    const seen = async (query: string) => new Set((await client.query(query)).rows.map(row => `${row.workspace_id} ${row.project_id}`));
    const owned = await seen("SELECT workspace_id, project_id FROM project_members WHERE role='owner'");
    const stated = await exists(client, 'project_state') ? await seen('SELECT workspace_id, project_id FROM project_state') : null;
    for (const key of known) {
      const [workspace, ...id] = key.split(' ');
      const lacks = [!owned.has(key) && 'chủ dự án', stated && !stated.has(key) && 'dòng project_state'].filter(Boolean);
      if (lacks.length) report.notes.push(`${workspace}: dự án "${id.join(' ')}" thiếu ${lacks.join(' và ')}`);
    }
  }
  return { report, parts };
}

async function countRows(client: PoolClient): Promise<SplitReport> {
  const { rows } = await client.query('SELECT (SELECT count(*)::int FROM workspaces) AS documents, (SELECT count(*)::int FROM projects) AS projects, (SELECT count(*)::int FROM charts) AS charts');
  return { state: 'split', ...rows[0], problems: [], notes: [] };
}

/** Compares, inside PostgreSQL, the documents in `source` with the rows. Returns every place that differs. */
async function differences(client: PoolClient, source: 'workspaces' | 'workspaces_before_split'): Promise<string[]> {
  const { rows } = await client.query(`WITH RECURSIVE tree AS (
      SELECT w.user_id AS ws, e.item, (e.ord - 1)::int AS pos, NULL::text AS parent
        FROM ${source} w, jsonb_array_elements(coalesce(w.data->'projects', '[]')) WITH ORDINALITY e(item, ord)
      UNION ALL
      SELECT t.ws, e.item, (e.ord - 1)::int, t.item->>'id'
        FROM tree t, jsonb_array_elements(coalesce(t.item->'children', '[]')) WITH ORDINALITY e(item, ord)
    ), chart AS (
      SELECT w.user_id AS ws, e.item, (e.ord - 1)::int AS pos
        FROM ${source} w, jsonb_array_elements(coalesce(w.data->'charts', '[]')) WITH ORDINALITY e(item, ord)
    )
    SELECT coalesce(t.ws, p.workspace_id) || ': dự án "' || coalesce(p.id, t.item->>'id') || '"' AS place
      FROM tree t FULL JOIN projects p ON p.workspace_id=t.ws AND p.id=t.item->>'id'
      WHERE t.ws IS NULL OR p.id IS NULL OR p.data <> t.item - 'children' OR p.parent_id IS DISTINCT FROM t.parent OR p.position <> t.pos
    UNION ALL
    SELECT coalesce(t.ws, c.workspace_id) || ': biểu đồ "' || coalesce(c.id, t.item->>'id') || '"'
      FROM chart t FULL JOIN charts c ON c.workspace_id=t.ws AND c.id=t.item->>'id'
      WHERE t.ws IS NULL OR c.id IS NULL OR c.data <> t.item OR c.position <> t.pos`);
  return rows.map(row => row.place);
}

async function lock(client: PoolClient): Promise<void> {
  await client.query("SET LOCAL lock_timeout = '5s'");
  await client.query(`LOCK TABLE workspaces, ${RIGHTS.join(', ')} IN ACCESS EXCLUSIVE MODE`);
}

export async function previewSplit(pool: Pool): Promise<SplitReport> {
  return withTransaction(pool, async client => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    return await isSplit(client) ? countRows(client) : (await inspect(client)).report;
  });
}

/** `whole` means a person has to run the split. A database without documents, and without a kept original, is `empty`: the server may prepare it. */
export async function rowsState(pool: Pool): Promise<'empty' | 'split' | 'whole'> {
  return withTransaction(pool, async client => {
    if (!await exists(client, 'workspaces')) return 'empty';
    if (await isSplit(client)) return 'split';
    for (const table of ['workspaces', 'workspaces_before_split']) {
      if (await exists(client, table) && (await client.query(`SELECT 1 FROM ${table} LIMIT 1`)).rowCount) return 'whole';
    }
    return 'empty';
  });
}

export async function runSplit(pool: Pool, onlyEmpty = false): Promise<SplitReport> {
  return withTransaction(pool, async client => {
    await lock(client);
    if (await isSplit(client)) return countRows(client);
    const { report, parts } = await inspect(client);
    if (onlyEmpty && report.documents) report.problems.push('cơ sở dữ liệu vừa có tài liệu mới');
    if (report.problems.length) throw new SplitStopped(report.problems);
    if (await exists(client, 'workspaces_before_split')) {
      report.notes.push('bản gốc của lần tách trước đã được thay bằng bản gốc của lần này');
      await client.query('DROP TABLE workspaces_before_split');
    }
    await client.query('CREATE TABLE workspaces_before_split AS SELECT *, now() AS copied_at FROM workspaces');
    await client.query('ALTER TABLE workspaces_before_split ADD PRIMARY KEY (user_id)');
    await client.query(await sql('tables.sql'));
    for (const [id, part] of parts) {
      await client.query(`INSERT INTO projects(workspace_id,id,parent_id,position,data,hash)
        SELECT $1, * FROM unnest($2::text[], $3::text[], $4::int[], $5::jsonb[], $6::text[])`,
      [id, part.projects.map(p => p.id), part.projects.map(p => p.parentId), part.projects.map(p => p.position), part.projects.map(p => JSON.stringify(p.data)), part.projects.map(p => p.hash)]);
      await client.query(`INSERT INTO charts(workspace_id,id,project_id,position,data,hash)
        SELECT $1, * FROM unnest($2::text[], $3::text[], $4::int[], $5::jsonb[], $6::text[])`,
      [id, part.charts.map(c => c.id), part.charts.map(c => c.projectId), part.charts.map(c => c.position), part.charts.map(c => JSON.stringify(c.data)), part.charts.map(c => c.hash)]);
      await client.query("UPDATE workspaces SET data = data - 'projects' - 'charts', schema_version = 2 WHERE user_id=$1", [id]);
    }
    if (await exists(client, 'project_state')) await client.query('UPDATE projects p SET rev=s.rev, updated_at=s.updated_at FROM project_state s WHERE s.workspace_id=p.workspace_id AND s.project_id=p.id');
    await client.query('SET CONSTRAINTS ALL IMMEDIATE');
    const wrong = await differences(client, 'workspaces_before_split');
    const rest = await client.query(`SELECT coalesce(b.user_id, w.user_id) AS id FROM workspaces_before_split b FULL JOIN workspaces w ON w.user_id=b.user_id
      WHERE b.user_id IS NULL OR w.user_id IS NULL OR w.data <> b.data - 'projects' - 'charts' OR w.revision <> b.revision OR w.updated_at <> b.updated_at`);
    for (const row of rest.rows) wrong.push(`${row.id}: phần chung`);
    if (wrong.length) throw new SplitStopped(wrong.map(place => `đối chiếu lệch ở ${place}`));
    await client.query(await sql('constraints.sql'));
    return { ...report, state: 'split' };
  });
}

/** Rebuilds the documents from the current rows, so saves made after the split are kept. */
export async function reverseSplit(pool: Pool): Promise<SplitReport> {
  return withTransaction(pool, async client => {
    await lock(client);
    if (!await isSplit(client)) return (await inspect(client)).report;
    await client.query('LOCK TABLE projects, charts IN ACCESS EXCLUSIVE MODE');
    await client.query(await sql('undo.sql'));
    const report = await countRows(client);
    for (const { user_id: id } of (await client.query('SELECT user_id FROM workspaces ORDER BY user_id')).rows) {
      const projects = (await client.query('SELECT id, parent_id AS "parentId", position, data FROM projects WHERE workspace_id=$1', [id])).rows;
      const charts = (await client.query('SELECT id, position, data FROM charts WHERE workspace_id=$1', [id])).rows;
      const built = assembleWorkspace({ rest: {}, projects, charts });
      await client.query("UPDATE workspaces SET data = data || $2::jsonb, schema_version = 1 WHERE user_id=$1", [id, JSON.stringify(built)]);
    }
    const wrong = await differences(client, 'workspaces');
    if (wrong.length) throw new SplitStopped(wrong.map(place => `đối chiếu lệch ở ${place}`));
    // The old server compares and writes project_state; after cleanup it recreates the table by itself.
    if (await exists(client, 'project_state')) {
      await client.query('DELETE FROM project_state');
      await client.query('INSERT INTO project_state(workspace_id,project_id,parent_id,hash,rev,updated_at) SELECT workspace_id,id,parent_id,hash,rev,updated_at FROM projects');
    }
    await client.query('DROP TABLE charts, projects');
    return { ...report, state: 'whole' };
  });
}

async function main(): Promise<void> {
  const flags = process.argv.slice(2);
  if (flags.length > 1 || (flags[0] && !['--run', '--reverse'].includes(flags[0]))) throw new Error('Dùng: split:projects [-- --run | -- --reverse]');
  if (!process.env.DATABASE_URL) throw new Error('Cần đặt DATABASE_URL');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const { host, port, database } = new pg.Client({ connectionString: process.env.DATABASE_URL });
    const before = await previewSplit(pool);
    const others = (await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND backend_type='client backend' AND pid<>pg_backend_pid()")).rows[0].n;
    const show = (report: SplitReport) => {
      console.log(`Trạng thái: ${report.state === 'split' ? 'đã tách' : 'chưa tách'} | ${report.documents} tài liệu, ${report.projects} dự án, ${report.charts} biểu đồ`);
      for (const note of report.notes) console.log(`  lưu ý: ${note}`);
      for (const problem of report.problems) console.log(`  PHẢI SỬA TRƯỚC: ${problem}`);
    };
    console.log(`Cơ sở dữ liệu: ${database} tại ${host}:${port}`);
    show(before);
    if (others) console.log(`  lưu ý: ${others} kết nối khác đang mở. Dừng máy chủ trước khi chạy.`);
    if (!flags[0]) { console.log('Chỉ xem trước, chưa đổi gì.'); return; }
    if (before.state === (flags[0] === '--run' ? 'split' : 'whole')) { console.log('Không có gì để làm.'); return; }
    if (before.problems.length) throw new SplitStopped(before.problems);
    // Two servers on this machine both hold a database named "memory", so the name alone does not prove the target.
    const phrase = `${database} ${before.projects}`;
    const ask = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await Promise.race([
      ask.question(`Gõ tên cơ sở dữ liệu và số dự án để tiếp tục (${phrase}): `),
      new Promise<string>(done => ask.once('close', () => done(''))),
    ]);
    ask.close();
    if (answer.trim() !== phrase) throw new Error('Không khớp. Dừng, không đổi gì.');
    show(flags[0] === '--run' ? await runSplit(pool) : await reverseSplit(pool));
    console.log('Đối chiếu khớp. Xong.');
  } finally { await pool.end(); }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch(error => { console.error((error as Error).message); process.exit(1); });
}
