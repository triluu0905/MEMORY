import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test as single } from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';
import { fingerprint, prepareRows, putDocument, readDocument } from './helpers/workspace-rows.mjs';
import { FULL, withLists } from './helpers/workspace-samples.mjs';
import { runSplit } from '../dist-server/server/split-projects.js';
import { workspaceHashes } from '../dist-server/server/project-merge.js';

// specs/project-rows/ACCEPTANCE.md, step 3: K13 to K27. Each test gets its own database.
// OLD_SERVER_DIR points at a built copy of the server from before the split; the cases that need it are skipped without it.
// They run four at a time.
const cases = [];
const test = (name, ...rest) => cases.push([name, { timeout: 180_000, ...(rest.length > 1 && rest[0]) }, rest.at(-1)]);
const OLD = process.env.OLD_SERVER_DIR;
const HERE = new URL('..', import.meta.url).pathname;
const schema = await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8');
const proj = (id, extra = {}) => ({ id, name: id, status: 'active', samples: [], processes: [], children: [], ...extra });
const find = (list, id) => { for (const item of list) { if (item.id === id) return item; const hit = find(item.children ?? [], id); if (hit) return hit; } return null; };
const outline = (list) => list.map((p) => (p.children.length ? [p.id, outline(p.children)] : p.id));
// FULL carries an old-style trash list that the save route refuses, before and after the split.
const SERVED = structuredClone(FULL);
SERVED.projects[1].trash = [{ id: 's0', kind: 'sample', deletedAt: 1700000000000, label: 'M0', deletedBy: { id: 'u1', name: 'Ánh' }, at: { index: 0 }, item: { id: 's0' } }];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withDatabase(work) {
  const admin = new pg.Pool({ connectionString: testDatabaseUrl(), max: 1 });
  const url = new URL(testDatabaseUrl());
  const name = `memory_test_rows_${randomBytes(6).toString('hex')}`;
  url.pathname = `/${name}`;
  await admin.query(`CREATE DATABASE ${name}`);
  const pool = new pg.Pool({ connectionString: url.href });
  const running = [];
  try { await work({ pool, url: url.href, start: async (dir, env) => { const s = await start(url.href, dir, env); running.push(s); return s; } }); }
  finally {
    for (const s of running) await s.stop();
    await pool.end();
    await admin.query(`DROP DATABASE ${name}`);
    await admin.end();
  }
}
/** Starts a server and waits until it answers or exits. */
async function start(databaseUrl, dir = HERE, env = {}) {
  const uploads = await mkdtemp(join(tmpdir(), 'memory-rows-'));
  const port = 25000 + Math.floor(Math.random() * 10000), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['dist-server/server/server.js'], { cwd: dir, env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploads, PORT: String(port), NODE_ENV: 'development', ...env }, stdio: ['ignore', 'ignore', 'pipe'] });
  const server = { errors: '', ready: false, code: null };
  child.stderr.on('data', (chunk) => { server.errors += chunk; });
  const ended = new Promise((resolve) => child.once('close', (code) => { server.code = code; resolve(); }));
  for (let i = 0; i < 100 && !server.ready && server.code === null; i += 1) {
    try { server.ready = (await fetch(`${base}/api/health`)).ok; } catch { await sleep(100); }
  }
  server.stop = async () => { if (child.exitCode === null) child.kill(); await ended; await rm(uploads, { recursive: true, force: true }); };
  server.call = async (path, method, payload, cookie) => {
    const response = await fetch(base + path, { method, headers: { ...(cookie && { cookie }), ...(payload && { 'content-type': 'application/json' }) }, body: payload && JSON.stringify(payload) });
    return { status: response.status, data: await response.json().catch(() => null), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  server.person = async (pool, label) => {
    const made = await server.call('/api/register', 'POST', { name: label, email: `zz-${label}-${randomUUID()}@example.test`, password: 'strong-password-123' });
    assert.equal(made.status, 200);
    await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [made.data.user.id]);
    return { id: made.data.user.id, cookie: made.cookie };
  };
  return server;
}
/** One business workspace on the new server. ann is the admin, bob and cat are editors without any project. */
async function lab({ pool, start: run }, document) {
  await prepareRows(pool);
  const server = await run();
  assert.ok(server.ready, server.errors);
  const org = randomUUID(), ws = randomUUID(), people = {};
  for (const name of ['ann', 'bob', 'cat']) people[name] = await server.person(pool, name);
  await pool.query("INSERT INTO organizations(id,name) VALUES($1,'zz')", [org]);
  await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','zz',$2)", [ws, org]);
  for (const [name, who] of Object.entries(people)) {
    await pool.query('INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,$3)', [org, who.id, name === 'ann' ? 'admin' : 'member']);
    if (name !== 'ann') await pool.query("INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,'editor')", [ws, who.id]);
  }
  if (document) await putDocument(pool, ws, document);
  const path = `/api/workspace?workspace=${ws}`;
  const access = (route, who, payload, method = 'POST') => server.call(`${route}${route.includes('?') ? '&' : '?'}workspace=${ws}`, method, payload, who.cookie);
  const get = async (who) => { const r = await server.call(path, 'GET', undefined, who.cookie); assert.equal(r.status, 200); return r.data; };
  const put = (who, held, data) => server.call(path, 'PUT', { data, revision: held.revision, baseHashes: held.hashes }, who.cookie);
  const edit = async (who, change) => { const held = await get(who), data = structuredClone(held.data); change(data); return put(who, held, data); };
  const rows = async (table) => Object.fromEntries((await pool.query(`SELECT * FROM ${table} WHERE workspace_id=$1`, [ws])).rows.map((r) => [r.id, r]));
  const own = (who, id, role = 'owner') => pool.query('INSERT INTO project_members(workspace_id,project_id,user_id,role) VALUES($1,$2,$3,$4)', [ws, id, who.id, role]);
  return { ...people, server, pool, ws, get, put, edit, rows, own, access, stored: () => readDocument(pool, ws) };
}
const inLab = (document, work) => withDatabase(async (database) => work(await lab(database, document)));

test('K13 loading gives the same document, revision and hashes', () => inLab(SERVED, async (w) => {
  const got = await w.get(w.ann);
  assert.deepEqual(got.data, withLists(SERVED));
  assert.equal(got.revision, '1');
  assert.deepEqual(got.hashes, workspaceHashes(SERVED));
  // Saving it back unchanged keeps every row as it was.
  const before = [await w.rows('projects'), await w.rows('charts')];
  assert.equal((await w.put(w.ann, got, got.data)).status, 200);
  assert.deepEqual([await w.rows('projects'), await w.rows('charts')], before);
  assert.deepEqual((await w.get(w.ann)).data, withLists(SERVED));
}));

test('K14 editing one project touches only its row', () => inLab(SERVED, async (w) => {
  const before = await w.rows('projects'), charts = await w.rows('charts');
  assert.equal((await w.edit(w.ann, (d) => { find(d.projects, 'a1').name = 'Mới'; })).status, 200);
  const after = await w.rows('projects');
  assert.equal(after.a1.rev, '2');
  assert.equal(after.a1.data.name, 'Mới');
  delete before.a1; delete after.a1;
  assert.deepEqual(after, before);
  assert.deepEqual(await w.rows('charts'), charts);
  // The shared part and a chart are saved too, without touching a project.
  assert.equal((await w.edit(w.ann, (d) => { d.laterField = { kept: 2 }; d.charts[0].name = 'Đổi'; })).status, 200);
  const last = await w.rows('projects'); delete last.a1;
  assert.deepEqual(last, before);
  const held = await w.get(w.ann);
  assert.deepEqual([held.data.laterField, held.data.charts[0].name, (await w.rows('charts')).k2.rev], [{ kept: 2 }, 'Đổi', '2']);
}));

test('K14 a project or chart without an id is refused, not dropped', () => inLab({ projects: [proj('a')], charts: [] }, async (w) => {
  const before = await fingerprint(w.pool, w.ws);
  for (const change of [
    (d) => d.projects.push({ name: 'no id' }), (d) => d.projects[0].children.push({ name: 'no id' }), (d) => d.projects.push(proj('a')),
    (d) => d.charts.push({ name: 'no id' }), (d) => d.charts.push({ id: 'k' }, { id: 'k' }), (d) => { d.projects[0].children = {}; },
  ]) assert.equal((await w.edit(w.ann, change)).status, 400, String(change));
  assert.deepEqual(await fingerprint(w.pool, w.ws), before);
}));

test('K15 two people saving two projects at once both keep their work', () => inLab({ projects: [proj('pa'), proj('pb')], charts: [] }, async (w) => {
  await w.own(w.bob, 'pa'); await w.own(w.cat, 'pb');
  for (let i = 1; i <= 10; i += 1) {
    const [b, c] = await Promise.all([w.get(w.bob), w.get(w.cat)]);
    find(b.data.projects, 'pa').name = `B${i}`; find(c.data.projects, 'pb').name = `C${i}`;
    const done = await Promise.all([w.put(w.bob, b, b.data), w.put(w.cat, c, c.data)]);
    assert.deepEqual(done.map((r) => r.status), [200, 200]);
    assert.deepEqual((await w.stored()).data.projects.map((p) => p.name), [`B${i}`, `C${i}`]);
  }
}));

test('K16 two people editing one project: the second is told, nothing is lost', () => inLab({ projects: [proj('pa')], charts: [] }, async (w) => {
  await w.own(w.bob, 'pa'); await w.own(w.cat, 'pa', 'editor');
  for (let i = 1; i <= 10; i += 1) {
    const [b, c] = await Promise.all([w.get(w.bob), w.get(w.cat)]);
    b.data.projects[0].name = `B${i}`; c.data.projects[0].name = `C${i}`;
    const done = await Promise.all([w.put(w.bob, b, b.data), w.put(w.cat, c, c.data)]);
    assert.deepEqual(done.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await w.stored()).data.projects[0].name, done[0].status === 200 ? `B${i}` : `C${i}`);
  }
}));

test('K17 a tab that keeps saving without reloading overwrites nobody', () => inLab({ projects: [proj('pa'), proj('pb')], charts: [] }, async (w) => {
  const old = await w.get(w.ann), data = structuredClone(old.data);
  await w.own(w.bob, 'pa');
  assert.equal((await w.edit(w.bob, (d) => { d.projects[0].name = 'B'; d.projects.push(proj('pn')); })).status, 200);
  let held = old;
  for (const name of ['A1', 'A2', 'A3']) {
    data.projects[1].name = name;
    const saved = await w.put(w.ann, held, data);
    assert.equal(saved.status, 200);
    held = saved.data;
    assert.deepEqual((await w.stored()).data.projects.map((p) => p.name), ['B', name, 'pn']);
  }
  data.projects[0].name = 'late';
  assert.equal((await w.put(w.ann, held, data)).status, 409);
  assert.equal((await w.stored()).data.projects[0].name, 'B');
}));

test('K18 one save creates, moves and deletes', () => inLab({ projects: [proj('old', { children: [proj('x', { children: [proj('y')] }), proj('z')] }), proj('b')], charts: [{ id: 'k', project: 'old' }] }, async (w) => {
  assert.equal((await w.edit(w.ann, (d) => {
    const [x, z] = find(d.projects, 'old').children;
    d.projects = [proj('new', { children: [z, proj('kid', { children: [x] })] }), d.projects[1]];
  })).status, 200);
  assert.deepEqual(outline((await w.get(w.ann)).data.projects), [['new', ['z', ['kid', [['x', ['y']]]]]], 'b']);
  const owners = (await w.pool.query("SELECT project_id FROM project_members WHERE workspace_id=$1 AND role='owner' ORDER BY 1", [w.ws])).rows;
  assert.deepEqual(owners.map((r) => r.project_id), ['kid', 'new']);
  assert.ok(!(await w.rows('projects')).old);
}));

test('K19 changing only the order is kept', () => inLab({ projects: [proj('a', { children: [proj('a1'), proj('a2'), proj('a3')] }), proj('b')], charts: [{ id: 'k1' }, { id: 'k2' }] }, async (w) => {
  assert.equal((await w.edit(w.ann, (d) => { d.projects.reverse(); find(d.projects, 'a').children.reverse(); d.charts.reverse(); })).status, 200);
  const got = await w.get(w.ann);
  assert.deepEqual(outline(got.data.projects), ['b', ['a', ['a3', 'a2', 'a1']]]);
  assert.deepEqual(got.data.charts.map((c) => c.id), ['k2', 'k1']);
  assert.ok(Object.values(await w.rows('projects')).every((r) => r.rev === '1'), 'content did not change');
}));

test('K20 two moves at once cannot make a loop', () => inLab({ projects: [proj('a'), proj('b')], charts: [] }, async (w) => {
  const move = (data, from, to) => { const [p] = data.projects.splice(data.projects.findIndex((x) => x.id === from), 1); find(data.projects, to).children.push(p); };
  for (let i = 0; i < 10; i += 1) {
    const [one, two] = await Promise.all([w.get(w.ann), w.get(w.ann)]);
    move(one.data, 'a', 'b'); move(two.data, 'b', 'a');
    const done = await Promise.all([w.put(w.ann, one, one.data), w.put(w.ann, two, two.data)]);
    assert.deepEqual(done.map((r) => r.status).sort(), [200, 409]);
    const tree = outline((await w.get(w.ann)).data.projects);
    assert.ok(['[["b",["a"]]]', '[["a",["b"]]]'].includes(JSON.stringify(tree)), JSON.stringify(tree));
    assert.equal((await w.edit(w.ann, (d) => { d.projects = [proj('a'), proj('b')]; })).status, 200);
  }
}));

test('K21 deleting a project, then undoing it', () => inLab({ projects: [proj('a', { samples: [{ id: 's1', code: 'S1', steps: [] }], children: [proj('a1')] }), proj('b')], charts: [{ id: 'k', name: 'k', project: 'a1' }] }, async (w) => {
  await w.own(w.bob, 'a'); await w.own(w.bob, 'b');
  assert.equal((await w.access('/api/project-members', w.bob, { projectId: 'a1', userId: w.cat.id, role: 'editor' }, 'PUT')).status, 200);
  assert.equal((await w.access('/api/project-follows', w.cat, { projectId: 'a1' }, 'PUT')).status, 200);
  assert.equal((await w.access('/api/project-access-requests', w.cat, { projectId: 'a' })).status, 200);
  assert.equal((await w.edit(w.bob, (d) => { d.projects[0].samples[0].code = 'S2'; d.projects[0].children[0].name = 'x'; })).status, 200);
  const count = async (table, key = 'workspace_id') => (await w.pool.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${key}=$1`, [w.ws])).rows[0].n;
  assert.deepEqual([await count('project_members'), await count('project_follows'), await count('project_access_requests')], [3, 1, 1]);
  const changes = await count('project_changes'), history = await count('sample_history', 'workspace_owner_id');
  assert.ok(changes > 0 && history > 0);
  const kept = (await w.get(w.ann)).data.projects[0];

  assert.equal((await w.edit(w.ann, (d) => { d.projects.shift(); })).status, 200);
  assert.deepEqual([await count('project_members'), await count('project_follows'), await count('project_access_requests')], [1, 0, 0], 'rights of the deleted projects are gone');
  assert.ok(await count('project_changes') >= changes && await count('sample_history', 'workspace_owner_id') > history);
  assert.equal((await w.rows('charts')).k.project_id, null);
  assert.deepEqual((await w.get(w.ann)).data.charts, [{ id: 'k', name: 'k', project: 'a1' }], 'the chart still remembers its project');

  assert.equal((await w.edit(w.ann, (d) => { d.projects.unshift(kept); })).status, 200);
  assert.equal((await w.rows('charts')).k.project_id, 'a1');
  assert.deepEqual((await w.get(w.ann)).data.projects[0], kept);
}));

test('K22 an error in the middle of a save changes nothing', () => inLab({ user: { name: 'x' }, projects: [proj('a'), proj('b'), proj('c')], charts: [{ id: 'k', name: 'k' }] }, async (w) => {
  await w.pool.query("CREATE FUNCTION zz_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'on purpose'; END $$");
  const before = await fingerprint(w.pool, w.ws);
  for (const [table, when] of [['projects', 'UPDATE'], ['projects', 'DELETE'], ['charts', 'UPDATE'], ['workspaces', 'UPDATE'], ['sample_history', 'INSERT'], ['project_members', 'INSERT']]) {
    await w.pool.query(`CREATE TRIGGER zz_fail AFTER ${when} ON ${table} FOR EACH ROW EXECUTE FUNCTION zz_fail()`);
    const saved = await w.edit(w.ann, (d) => {
      d.user.name = 'y'; d.projects[0].name = 'new'; d.projects[1].samples.push({ id: 's', code: 'S', steps: [] }); d.projects.pop(); d.projects.push(proj('d')); d.charts[0].name = 'new';
    });
    assert.equal(saved.status, 500, `${table} ${when}`);
    assert.deepEqual(await fingerprint(w.pool, w.ws), before, `${table} ${when}`);
    await w.pool.query(`DROP TRIGGER zz_fail ON ${table}`);
  }
}));

test('K23 reading during saves never mixes two versions', () => inLab({ stamp: 0, projects: Array.from({ length: 40 }, (_, i) => proj(`p${i}`, { stamp: 0 })), charts: [{ id: 'k', stamp: 0 }] }, async (w) => {
  let saving = true, reads = 0;
  const seen = new Set();
  const reader = async () => {
    while (saving) {
      const { data, revision, hashes } = await w.get(w.bob);
      const stamps = new Set([data.stamp, ...data.projects.map((p) => p.stamp), ...data.charts.map((c) => c.stamp)]);
      assert.equal(stamps.size, 1, `mixed: ${[...stamps]}`);
      assert.equal(Number(revision), data.stamp + 1);
      assert.deepEqual(hashes, workspaceHashes(data));
      // A new project appears and the last one goes with every save, so row counts are checked too.
      assert.equal(data.projects.length, 40);
      seen.add(data.stamp); reads += 1;
    }
  };
  const readers = [reader(), reader(), reader()];
  try {
    for (let i = 1; i <= 40; i += 1) {
      const saved = await w.edit(w.ann, (d) => { d.projects.pop(); d.projects.unshift(proj(`n${i}`)); d.stamp = i; for (const p of [...d.projects, ...d.charts]) p.stamp = i; });
      assert.equal(saved.status, 200);
    }
  } finally { saving = false; await Promise.all(readers); }
  assert.ok(reads > 20 && seen.size > 5, `${reads} reads, ${seen.size} versions`);
}));

test('K24 a refused save writes to no table', () => inLab({ projects: [proj('pa', { children: [proj('pa1')] }), proj('pb')], charts: [{ id: 'k', project: 'pa' }] }, async (w) => {
  await w.own(w.bob, 'pb');
  const before = await fingerprint(w.pool, w.ws);
  for (const change of [
    (d) => { d.projects[0].name = 'x'; }, (d) => { d.projects.shift(); }, (d) => { d.projects.reverse(); },
    (d) => { d.projects.push(d.projects[0].children.pop()); }, (d) => { d.projects[1].children.push(d.projects.shift()); },
    (d) => { d.projects[1].name = 'mine'; d.projects[0].children[0].name = 'not mine'; },
  ]) {
    assert.equal((await w.edit(w.bob, change)).status, 403, String(change));
    assert.deepEqual(await fingerprint(w.pool, w.ws), before, String(change));
  }
  assert.equal((await w.edit(w.bob, (d) => { d.projects[1].name = 'mine'; })).status, 200);
  assert.notDeepEqual((await fingerprint(w.pool, w.ws)).projects, before.projects, 'the check itself notices a change');
}));

test('K25 granting, asking, deciding and following while the project is being deleted', () => inLab({ projects: [proj('a'), proj('b')], charts: [] }, async (w) => {
  const grant = (role) => () => w.access('/api/project-members', w.ann, { projectId: 'a', userId: w.cat.id, role }, 'PUT');
  const doors = {
    'grant editor': grant('editor'), 'grant owner': grant('owner'), 'take away': grant('none'),
    follow: () => w.access('/api/project-follows', w.cat, { projectId: 'a' }, 'PUT'),
    ask: () => w.access('/api/project-access-requests', w.cat, { projectId: 'a' }),
    approve: (id) => w.access(`/api/project-access-requests/${id}`, w.ann, { decision: 'approve' }),
    reject: (id) => w.access(`/api/project-access-requests/${id}`, w.ann, { decision: 'reject' }),
  };
  for (const [name, call] of Object.entries(doors)) {
    await putDocument(w.pool, w.ws, { projects: [proj('a'), proj('b')], charts: [] });
    await w.own(w.bob, 'a');
    const request = randomUUID();
    if (/approve|reject/.test(name)) await w.pool.query("INSERT INTO project_access_requests(id,workspace_id,project_id,requester_id) VALUES($1,$2,'a',$3)", [request, w.ws, w.cat.id]);
    const other = await w.pool.connect();
    try {
      await other.query('BEGIN');
      await other.query("DELETE FROM projects WHERE workspace_id=$1 AND id='a'", [w.ws]);
      const answer = call(request);
      await sleep(300);
      await other.query('COMMIT');
      assert.equal((await answer).status, 404, name);
    } finally { other.release(); }
    const left = await w.pool.query("SELECT 1 FROM project_members WHERE workspace_id=$1 AND project_id='a' UNION ALL SELECT 1 FROM notifications WHERE payload->>'projectId'='a'", [w.ws]);
    assert.equal(left.rowCount, 0, name);
  }
  // The same race through real saves: no answer may be a server error, which is also how a deadlock would show.
  for (let i = 0; i < 25; i += 1) {
    await putDocument(w.pool, w.ws, { projects: [proj('a'), proj('b')], charts: [] });
    await w.own(w.bob, 'a');
    const request = randomUUID();
    await w.pool.query("INSERT INTO project_access_requests(id,workspace_id,project_id,requester_id) VALUES($1,$2,'a',$3)", [request, w.ws, w.cat.id]);
    const held = await w.get(w.ann);
    const calls = [w.put(w.ann, held, { ...held.data, projects: held.data.projects.slice(1) }), doors.approve(request), doors.follow(), ...(i % 2 ? [doors['grant owner']()] : [])];
    const done = await Promise.all(calls);
    if (done.some((r) => r.status === 429)) { await w.pool.query('SELECT 1'); }
    assert.ok(done.every((r) => r.status < 500), JSON.stringify(done.map((r) => [r.status, r.data])));
    assert.equal(done[0].status, 200);
  }
}));

test('K26 a tab opened before the split can still save', () => withDatabase(async ({ pool, start: run }) => {
  await pool.query(schema);
  const document = { user: { name: 'x' }, projects: [proj('a', { children: [proj('a1')] }), { id: 'bare', name: 'bare' }], charts: [{ id: 'k', project: 'a1' }] };
  let who, held;
  if (OLD) {
    const old = await run(OLD);
    assert.ok(old.ready, old.errors);
    who = await old.person(pool, 'ann');
    assert.equal((await old.call('/api/workspace', 'PUT', { data: document, revision: 0 }, who.cookie)).status, 200);
    held = (await old.call('/api/workspace', 'GET', undefined, who.cookie)).data;
    await old.stop();
  }
  await runSplit(pool);
  const server = await run();
  assert.ok(server.ready, server.errors);
  if (!OLD) {
    who = await server.person(pool, 'ann');
    await putDocument(pool, who.id, document, 4);
    held = { data: document, revision: '4', hashes: workspaceHashes(document) };
  }
  const now = (await server.call('/api/workspace', 'GET', undefined, who.cookie)).data;
  assert.deepEqual([now.data, now.revision, now.hashes], [withLists(held.data), held.revision, held.hashes], 'K13: same answer before and after');
  const data = structuredClone(held.data);
  data.projects[0].children[0].name = 'after'; data.projects[1].name = 'after too';
  const saved = await server.call('/api/workspace', 'PUT', { data, revision: held.revision, baseHashes: held.hashes }, who.cookie);
  assert.deepEqual([saved.status, saved.data.stale], [200, []]);
  const again = structuredClone(data); again.projects[0].name = 'second';
  assert.equal((await server.call('/api/workspace', 'PUT', { data: again, revision: saved.data.revision, baseHashes: saved.data.hashes }, who.cookie)).status, 200);
  assert.deepEqual((await readDocument(pool, who.id)).data, withLists(again));
}));

const everything = async (pool) => {
  const out = {};
  for (const { t } of (await pool.query("SELECT tablename AS t FROM pg_tables WHERE schemaname='public' ORDER BY 1")).rows)
    out[t] = (await pool.query(`SELECT count(*)::int AS n, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM ${t} x`)).rows[0];
  out.constraints = (await pool.query("SELECT conname, pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1,2")).rows;
  return out;
};
test('K27 the new server refuses a database that is not split', () => withDatabase(async ({ pool, start: run }) => {
  await pool.query(schema);
  const id = randomUUID();
  await pool.query("INSERT INTO users(id,email,name,password_salt,password_hash) VALUES($1,'zz@example.test','zz','s','h')", [id]);
  await pool.query('INSERT INTO workspaces(user_id,data) VALUES($1,$2)', [id, JSON.stringify(FULL)]);
  const before = await everything(pool);
  for (const env of [{}, { SKIP_SCHEMA: '1' }]) {
    const server = await run(undefined, env);
    assert.deepEqual([server.ready, server.code], [false, 1]);
    assert.match(server.errors, /split:projects/);
    assert.deepEqual(await everything(pool), before);
  }
  // Even with no document left, a kept original must never be replaced by the server on its own.
  await pool.query('CREATE TABLE workspaces_before_split AS SELECT * FROM workspaces');
  await pool.query('DELETE FROM workspaces');
  const server = await run();
  assert.deepEqual([server.ready, server.code], [false, 1]);
  assert.equal((await pool.query('SELECT 1 FROM workspaces_before_split')).rowCount, 1);
}));
test('K27 the new server prepares an empty database by itself', () => withDatabase(async ({ pool, start: run }) => {
  const server = await run();
  assert.ok(server.ready, server.errors);
  const who = await server.person(pool, 'ann');
  assert.equal((await server.call('/api/workspace', 'PUT', { data: SERVED, revision: 0 }, who.cookie)).status, 200);
  assert.deepEqual((await server.call('/api/workspace', 'GET', undefined, who.cookie)).data.data, withLists(SERVED));
  await server.stop();
  const again = await run();
  assert.ok(again.ready, 'and starts again on it');
  assert.deepEqual((await again.call('/api/workspace', 'GET', undefined, who.cookie)).data.data, withLists(SERVED));
}));
test('K27 the old server cannot save after the split', { skip: !OLD && 'set OLD_SERVER_DIR' }, () => withDatabase(async ({ pool, start: run }) => {
  await prepareRows(pool);
  const old = await run(OLD);
  assert.ok(old.ready, old.errors);
  const who = await old.person(pool, 'ann');
  await putDocument(pool, who.id, SERVED, 3);
  const before = await fingerprint(pool, who.id);
  const save = await old.call('/api/workspace', 'PUT', { data: { ...SERVED, projects: [proj('only')] }, revision: 3 }, who.cookie);
  assert.equal(save.status, 500);
  assert.deepEqual(await fingerprint(pool, who.id), before);
}));

describe('projects as rows: the server', { concurrency: 4 }, () => { for (const args of cases) single(...args); });
