import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';
import { FULL, withLists } from './helpers/workspace-samples.mjs';
import { previewSplit, reverseSplit, runSplit } from '../dist-server/server/split-projects.js';
import { workspaceHashes } from '../dist-server/server/project-merge.js';
import { flattenProjects, projectHash } from '../dist-server/server/project-tree.js';

// specs/project-rows/ACCEPTANCE.md, step 2. Splitting changes the whole database, so every case gets its own one.
const schema = await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8');

async function withDatabase(work) {
  const admin = new pg.Pool({ connectionString: testDatabaseUrl(), max: 1 });
  const url = new URL(testDatabaseUrl());
  const name = `memory_test_split_${randomBytes(6).toString('hex')}`;
  url.pathname = `/${name}`;
  await admin.query(`CREATE DATABASE ${name}`);
  const pool = new pg.Pool({ connectionString: url.href });
  try {
    await pool.query(schema);
    await work(pool, url.href);
  } finally {
    await pool.end();
    await admin.query(`DROP DATABASE ${name}`);
    await admin.end();
  }
}
/** A user with a document, plus the owner and state rows the current server writes. */
async function person(pool, document, { rights = true, id = randomUUID() } = {}) {
  await pool.query("INSERT INTO users(id,email,name,password_salt,password_hash) VALUES($1,$2,'zz','s','h')", [id, `zz-${id}@example.test`]);
  if (document === undefined) return id;
  await pool.query("INSERT INTO workspaces(user_id,data,revision,updated_at) VALUES($1,$2,7,'2026-01-02T03:04:05Z')", [id, JSON.stringify(document)]);
  if (rights) {
    for (const p of flattenProjects(document.projects)) {
      await pool.query("INSERT INTO project_members(workspace_id,project_id,user_id,role) VALUES($1,$2,$1,'owner')", [id, p.id]);
      await pool.query('INSERT INTO project_state(workspace_id,project_id,parent_id,hash,rev) VALUES($1,$2,$3,$4,5)', [id, p.id, p.parentId, projectHash(p)]);
    }
  }
  return id;
}
/** Every row of every table, and every constraint and default: proof that nothing at all changed. */
async function everything(pool) {
  const tables = (await pool.query("SELECT tablename AS t FROM pg_tables WHERE schemaname='public' ORDER BY 1")).rows.map((r) => r.t);
  const out = {};
  for (const t of tables) out[t] = (await pool.query(`SELECT count(*)::int AS n, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM ${t} x`)).rows[0];
  out.constraints = (await pool.query("SELECT conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) AS c FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1")).rows.map((r) => r.c);
  out.defaults = (await pool.query("SELECT table_name || '.' || column_name || ' ' || column_default AS d FROM information_schema.columns WHERE table_schema='public' AND column_default IS NOT NULL ORDER BY 1")).rows.map((r) => r.d);
  return out;
}
const documents = async (pool) => (await pool.query('SELECT user_id, data, revision, updated_at, schema_version FROM workspaces ORDER BY user_id')).rows;
async function refuses(pool, message) {
  const before = await everything(pool);
  await assert.rejects(runSplit(pool), message);
  assert.deepEqual(await everything(pool), before, 'nothing changed');
}

test('K1 K2 K3 K7 K10 K11 split, then reverse', () => withDatabase(async (pool) => {
  const full = await person(pool, FULL);
  const empty = await person(pool, {}), partial = await person(pool, { user: { name: 'x' }, projects: [{ id: 'a' }] });
  await person(pool, undefined);
  const bare = await person(pool, { projects: [{ id: 'a', children: [] }], charts: [] }, { rights: false });
  const before = await documents(pool), clean = await everything(pool);

  const report = await runSplit(pool);
  assert.deepEqual([report.state, report.documents, report.projects, report.charts], ['split', 4, 8, 3]);
  assert.ok(report.notes.some((n) => n.includes(bare) && n.includes('thiếu chủ dự án và dòng project_state')), 'K7');
  assert.ok(report.notes.some((n) => n.includes(full) && n.includes('"k3"')), 'K5');

  const shared = (await pool.query('SELECT data, revision, schema_version FROM workspaces WHERE user_id=$1', [full])).rows[0];
  assert.deepEqual(shared.data.laterField, FULL.laterField, 'K3');
  assert.ok(!('projects' in shared.data) && !('charts' in shared.data));
  assert.deepEqual([shared.revision, shared.schema_version], ['7', 2], 'K10');
  const rows = (await pool.query('SELECT id, parent_id, hash, rev FROM projects WHERE workspace_id=$1', [full])).rows;
  const charts = (await pool.query('SELECT id, project_id, hash FROM charts WHERE workspace_id=$1 ORDER BY position', [full])).rows;
  assert.deepEqual(Object.fromEntries([...rows.map((r) => [r.id, r.hash]), ...charts.map((c) => [`chart:${c.id}`, c.hash])]), workspaceHashes(FULL), 'K10');
  assert.ok(rows.every((r) => r.rev === '5'), 'rev comes from project_state');
  assert.deepEqual(charts.map((c) => [c.id, c.project_id]), [['k2', 'a1'], ['k1', null], ['k3', null]]);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM projects WHERE workspace_id=$1', [empty])).rows[0].n, 0, 'K2');

  await reverseSplit(pool);
  const after = await documents(pool);
  assert.deepEqual(after, before.map((d) => ({ ...d, data: withLists(d.data) })), 'K11');
  assert.deepEqual(after.find((d) => d.user_id === partial).data, { user: { name: 'x' }, projects: [{ id: 'a', children: [] }], charts: [] });
  const back = await everything(pool);
  assert.deepEqual([back.constraints.filter((c) => !c.startsWith('workspaces_before_split')), back.defaults], [clean.constraints, clean.defaults], 'K11: structure is back');
  assert.deepEqual(back.project_members, clean.project_members);
  assert.ok(!('projects' in back) && !('charts' in back));

  const again = await runSplit(pool);
  assert.equal(again.state, 'split', 'can be split again');
  assert.ok(again.notes.some((n) => n.includes('bản gốc của lần tách trước')));
}));

test('K11 saves made after the split survive the reverse command, also without project_state', () => withDatabase(async (pool) => {
  const id = await person(pool, FULL);
  await runSplit(pool);
  await pool.query("UPDATE projects SET data = data || '{\"name\":\"Đổi sau khi tách\"}' WHERE workspace_id=$1 AND id='a1x'", [id]);
  await pool.query("INSERT INTO projects(workspace_id,id,parent_id,position,data,hash) VALUES($1,'new','c',0,'{\"id\":\"new\"}','h')", [id]);
  await pool.query("UPDATE workspaces SET data = data || '{\"lastP\":\"new\"}', revision = 8 WHERE user_id=$1", [id]);
  await pool.query('DROP TABLE project_state, workspaces_before_split'); // K37: as after step 6
  await reverseSplit(pool);
  const expected = withLists(structuredClone(FULL));
  expected.projects[1].children[1].children[0].name = 'Đổi sau khi tách';
  expected.projects[2].children = [{ id: 'new', children: [] }];
  expected.lastP = 'new';
  const [row] = await documents(pool);
  assert.deepEqual(row.data, expected);
  assert.equal(row.revision, '8');
}));

test('K4 K5 K6 bad data stops the command and changes nothing', async () => {
  const cases = [
    [{ projects: [{ id: 'a' }, { name: 'no id' }] }, /dự án thiếu id: projects\[1\]/],
    [{ projects: [{ id: 'a', children: [{ id: 'a' }] }] }, /dự án trùng id "a"/],
    [{ projects: [], charts: [{ name: 'x' }] }, /biểu đồ thiếu id/],
    [{ projects: [], charts: [{ id: 'k' }, { id: 'k' }] }, /biểu đồ trùng id "k"/],
  ];
  await withDatabase(async (pool) => {
    await person(pool, FULL);
    const id = await person(pool, {}, { rights: false });
    for (const [doc, message] of cases) {
      await pool.query('UPDATE workspaces SET data=$2 WHERE user_id=$1', [id, JSON.stringify(doc)]);
      await refuses(pool, message);
    }
    await pool.query("UPDATE workspaces SET data='{}' WHERE user_id=$1", [id]);
    const orphans = [
      ["INSERT INTO project_members(workspace_id,project_id,user_id,role) VALUES($1,'gone',$1,'editor')", 'project_members'],
      ["INSERT INTO project_follows(workspace_id,project_id,user_id) VALUES($1,'gone',$1)", 'project_follows'],
      ["INSERT INTO project_access_requests(id,workspace_id,project_id,requester_id,status) VALUES(gen_random_uuid(),$1,'gone',$1,'rejected')", 'project_access_requests'],
    ];
    for (const [insert, table] of orphans) {
      await pool.query(insert, [id]);
      await refuses(pool, new RegExp(`${table} có 1 dòng trỏ tới dự án không có "gone"`));
      await pool.query(`DELETE FROM ${table} WHERE project_id='gone'`);
    }
    assert.equal((await runSplit(pool)).state, 'split', 'runs once the data is repaired');
  });
});

test('K8 a failure at the last workspace, or a difference found by the check, undoes everything', () => withDatabase(async (pool) => {
  await person(pool, FULL, { id: '00000000-0000-4000-8000-000000000001' });
  const last = await person(pool, FULL, { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff' });
  const trigger = (body) => pool.query(`CREATE OR REPLACE FUNCTION zz_break() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id='${last}' THEN ${body} END IF; RETURN NEW; END $$`);
  await trigger("RAISE EXCEPTION 'zz broken';");
  await pool.query('CREATE TRIGGER zz_break BEFORE UPDATE ON workspaces FOR EACH ROW EXECUTE FUNCTION zz_break()');
  await refuses(pool, /zz broken/);
  await trigger("NEW.data := NEW.data || '{\"lastP\":\"tampered\"}';");
  await refuses(pool, /đối chiếu lệch ở ffffffff-.*phần chung/);
  // The rows themselves: change one project after it is copied, before the check.
  await trigger("UPDATE projects SET data = data || '{\"name\":\"tampered\"}' WHERE workspace_id=NEW.user_id AND id='a1x'; UPDATE charts SET position=9 WHERE workspace_id=NEW.user_id AND id='k1';");
  await refuses(pool, /dự án "a1x"[\s\S]*biểu đồ "k1"/);
}));

test('K8 the reverse command also undoes everything when a row cannot be placed', () => withDatabase(async (pool) => {
  const id = await person(pool, FULL);
  await runSplit(pool);
  await pool.query("UPDATE projects SET parent_id='a1x' WHERE workspace_id=$1 AND id='a'", [id]); // a loop
  const before = await everything(pool);
  await assert.rejects(reverseSplit(pool), /không nối được về gốc/);
  assert.deepEqual(await everything(pool), before);
}));

test('K9 preview writes nothing, a second run changes nothing', () => withDatabase(async (pool) => {
  await person(pool, FULL);
  const before = await everything(pool);
  const preview = await previewSplit(pool);
  assert.deepEqual([preview.state, preview.documents, preview.projects, preview.charts, preview.problems], ['whole', 1, 6, 3, []]);
  assert.deepEqual(await everything(pool), before);
  await reverseSplit(pool);
  assert.deepEqual(await everything(pool), before, 'reversing an unsplit database does nothing');
  await runSplit(pool);
  const once = await everything(pool);
  await runSplit(pool);
  assert.deepEqual(await everything(pool), once);
  assert.equal((await previewSplit(pool)).state, 'split');
}));

test('after the split the database itself refuses old saves and rights on missing projects', () => withDatabase(async (pool) => {
  const id = await person(pool, FULL), fresh = await person(pool, undefined);
  await runSplit(pool);
  // The two statements the current server uses to save.
  await assert.rejects(pool.query('UPDATE workspaces SET data=$2::jsonb,revision=revision+1 WHERE user_id=$1', [id, JSON.stringify(FULL)]), /workspaces_split_check/);
  await assert.rejects(pool.query('INSERT INTO workspaces(user_id,data,revision) VALUES($1,$2::jsonb,1)', [fresh, JSON.stringify(FULL)]), /workspaces_split_check/);
  await assert.rejects(pool.query("INSERT INTO project_follows(workspace_id,project_id,user_id) VALUES($1,'gone',$1)", [id]), { code: '23503' });
  await pool.query('DELETE FROM users WHERE id=$1', [id]);
  for (const t of ['projects', 'charts', 'project_members']) assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n, 0, `${t} go with the workspace`);
  await pool.query(schema); // the server runs this on every start
}));

test('K12 the command names its target and stops on a wrong answer', () => withDatabase(async (pool, url) => {
  await person(pool, FULL);
  const name = new URL(url).pathname.slice(1);
  const run = (flags, input = '') => {
    const r = spawnSync(process.execPath, ['dist-server/server/split-projects.js', ...flags], { cwd: new URL('..', import.meta.url), env: { ...process.env, DATABASE_URL: url }, input, encoding: 'utf8', timeout: 20000 });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const before = await everything(pool);
  const preview = run([]);
  assert.equal(preview.code, 0);
  assert.match(preview.out, new RegExp(`${name} tại .*:\\d+[\\s\\S]*1 tài liệu, 6 dự án, 3 biểu đồ[\\s\\S]*Chỉ xem trước`));
  assert.ok(!new URL(url).password || !preview.out.includes(`:${new URL(url).password}@`), 'never prints the address with its password');
  for (const input of ['', '\n', 'yes\n', `${name}\n`, `${name} 5\n`]) {
    const r = run(['--run'], input);
    assert.equal(r.code, 1, `answer ${JSON.stringify(input)}`);
    assert.match(r.out, /Dừng, không đổi gì/);
  }
  assert.equal(run(['--force']).code, 1);
  assert.deepEqual(await everything(pool), before);
  const done = run(['--run'], `${name} 6\n`);
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, /đã tách[\s\S]*Đối chiếu khớp/);
  assert.equal(run(['--reverse'], `${name} 6\n`).code, 0);
  assert.equal((await previewSplit(pool)).state, 'whole');
}));
