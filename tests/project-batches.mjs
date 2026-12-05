import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { closeBatches } from '../dist-server/server/project-changes.js';

// D-27 step 5: P16, P17, P28. Batched change notifications. Disposable database only.
const proj = (id, extra = {}) => ({ id, name: id, status: 'active', samples: [], processes: [], children: [], ...extra });
test('batched notifications', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-pa-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const userIds = [], orgIds = [];
  let server;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    server = spawn(process.execPath, ['dist-server/server/server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploadDir, PORT: String(port), JOBS_INTERVAL_MS: '3600000', NODE_ENV: 'development' }, stdio: 'ignore' });
    let ready = false;
    for (let attempt = 0; attempt < 40 && !ready; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${server.exitCode}`);
      try { ready = (await fetch(`${base}/api/health`)).ok; } catch { await new Promise(resolve => setTimeout(resolve, 100)); }
    }
    assert.ok(ready);
    const call = async (path, method = 'GET', payload, cookie) => {
      const headers = cookie ? { cookie } : {};
      if (payload !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(base + path, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
      return { status: response.status, data: await response.json().catch(() => null), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    };
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const person = async label => {
      const response = await call('/api/register', 'POST', { name: label, email: `zz-${label}-${suffix}@example.test`, password: 'strong-password-123' });
      assert.equal(response.status, 200);
      userIds.push(response.data.user.id);
      await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [response.data.user.id]); // D-33: sensitive actions need a verified email
      return { id: response.data.user.id, cookie: response.cookie, label };
    };
    const people = {};
    for (const label of ['admin', 'alice', 'bob', 'carol', 'eve']) people[label] = await person(label);
    const P = people;
    const org = randomUUID(); orgIds.push(org);
    const biz = randomUUID();
    await pool.query("INSERT INTO organizations(id,name) VALUES($1,'zz batches')", [org]);
    await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','zz',$2)", [biz, org]);
    await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'admin')", [org, P.admin.id]);
    for (const who of [P.alice, P.bob, P.carol]) {
      await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'member')", [org, who.id]);
      await pool.query("INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,'editor')", [biz, who.id]);
    }
    await pool.query("INSERT INTO workspaces(user_id,data,revision) VALUES($1,$2,1)", [biz, JSON.stringify({ projects: [], charts: [] })]);
    const api = (who, method, path, payload) => call(`${path}${path.includes('?') ? '&' : '?'}workspace=${biz}`, method, payload, who.cookie);
    const save = async (who, change) => {
      const l = await api(who, 'GET', '/api/workspace'); const data = structuredClone(l.data.data); change(data);
      return api(who, 'PUT', '/api/workspace', { data, revision: l.data.revision, baseHashes: l.data.hashes });
    };
    const find = (list, id) => { for (const item of list) { if (item.id === id) return item; const hit = find(item.children ?? [], id); if (hit) return hit; } return null; };
    const touch = (id, n) => d => { find(d.projects, id).name = `${id}-${n}`; };
    const notes = async (who, kind = 'project_changes_batch') => (await pool.query('SELECT payload FROM notifications WHERE user_id=$1 AND kind=$2 ORDER BY created_at, id', [who.id, kind])).rows.map(r => r.payload);
    const minutes = m => new Date(Date.now() + m * 60_000);

    assert.equal((await save(P.alice, d => d.projects.push(proj('pa', { samples: [{ id: 's1', code: 'S1', note: 'x' }] }))) ).status, 200);
    assert.equal((await save(P.carol, d => d.projects.push(proj('pc')))).status, 200);
    for (const [id, who] of [['pa', P.bob], ['pa', P.carol], ['pc', P.bob]]) {
      const owner = id === 'pa' ? P.alice : P.carol;
      assert.equal((await api(owner, 'PUT', '/api/project-members', { projectId: id, userId: who.id, role: 'editor' })).status, 200);
    }
    // the owners' own saves above created change rows: they must produce no notification
    await closeBatches(pool, { now: minutes(30) });
    assert.deepEqual(await notes(P.alice), []); assert.deepEqual(await notes(P.carol), [], 'P16: owner edits notify nobody');

    // P28 a: 10 saves, then silence
    for (let i = 0; i < 10; i++) assert.equal((await save(P.bob, touch('pa', i))).status, 200);
    assert.equal(await closeBatches(pool), 0, 'still within 15 minutes');
    assert.equal(await closeBatches(pool, { now: minutes(16) }), 1);
    let got = await notes(P.alice);
    assert.equal(got.length, 1, 'P16: one notification for the whole session');
    assert.equal(got[0].saves, 10); assert.equal(got[0].actorId, P.bob.id); assert.equal(got[0].projectId, 'pa'); assert.deepEqual(got[0].parts, ['details']);
    // g / idempotent, also under a race
    assert.equal(await closeBatches(pool, { now: minutes(60) }), 0, 'closing twice sends nothing more');
    // b: pagehide closes early and only the caller's sessions
    assert.equal((await save(P.bob, d => { find(d.projects, 'pa').samples[0].note = 'changed'; })).status, 200);
    assert.equal((await api(P.carol, 'POST', '/api/project-changes/close')).status, 200);
    assert.equal((await notes(P.alice)).length, 1, 'someone else closing does not close bob');
    assert.equal((await api(P.bob, 'POST', '/api/project-changes/close')).status, 200);
    got = await notes(P.alice);
    assert.equal(got.length, 2); assert.deepEqual(got[1].parts, ['samples']); assert.equal(got[1].saves, 1);
    // f: a later save opens a new session
    assert.equal((await save(P.bob, touch('pa', 'again'))).status, 200);
    assert.equal(await closeBatches(pool, { now: minutes(20) }), 1);
    assert.equal((await notes(P.alice)).length, 3);
    // d: two people, one project: two notifications. e: one person, two owners: one each
    assert.equal((await save(P.bob, touch('pa', 'b'))).status, 200);
    assert.equal((await save(P.carol, touch('pa', 'c'))).status, 200);
    assert.equal((await save(P.bob, touch('pc', 'b'))).status, 200);
    const before = (await notes(P.alice)).length, beforeC = (await notes(P.carol)).length;
    await Promise.all([closeBatches(pool, { now: minutes(20) }), closeBatches(pool, { now: minutes(20) })]);
    const after = await notes(P.alice);
    assert.equal(after.length - before, 2, 'P28 d: one per person');
    assert.deepEqual(after.slice(-2).map(n => n.actorId).sort(), [P.bob.id, P.carol.id].sort());
    assert.equal((await notes(P.carol)).length - beforeC, 1, 'P28 e: pc goes to its own owner, once, even with two closers at once');
    // max length: a session older than 2 hours closes and a new one opens
    assert.equal((await save(P.bob, touch('pa', 'old'))).status, 200);
    await pool.query("UPDATE project_changes SET saved_at = now() - interval '130 minutes' WHERE batch_id IS NULL");
    assert.equal((await save(P.bob, touch('pa', 'new'))).status, 200);
    const n0 = (await notes(P.alice)).length;
    assert.equal(await closeBatches(pool), 1, 'old session closed, recent one stays open');
    assert.equal((await notes(P.alice)).length - n0, 1);
    assert.equal((await pool.query('SELECT count(*)::int n FROM project_changes WHERE batch_id IS NULL')).rows[0].n, 1);
    // logout closes the person's sessions
    assert.equal((await call('/api/logout', 'POST', undefined, P.bob.cookie)).status, 200);
    assert.equal((await pool.query('SELECT count(*)::int n FROM project_changes WHERE batch_id IS NULL')).rows[0].n, 0);
    assert.equal((await notes(P.alice)).length - n0, 2);
    // nobody outside the workspace is notified
    const members = new Set([P.alice.id, P.carol.id, P.admin.id]);
    const all = (await pool.query("SELECT user_id FROM notifications WHERE kind='project_changes_batch'")).rows;
    assert.equal(all.every(r => members.has(r.user_id)), true);
    assert.deepEqual(await notes(P.eve), []);

    // list and mark read
    const list = await call('/api/notifications', 'GET', undefined, P.alice.cookie);
    assert.equal(list.status, 200); assert.equal(list.data.unread, list.data.items.length > 50 ? 50 : (await notes(P.alice)).length);
    assert.equal((await call('/api/notifications/read', 'POST', { all: true }, P.alice.cookie)).status, 200);
    assert.equal((await call('/api/notifications', 'GET', undefined, P.alice.cookie)).data.unread, 0);
    assert.equal((await call('/api/notifications', 'GET', undefined, P.carol.cookie)).data.unread > 0, true, 'marking read affects only the caller');

    // P17: recording failure does not undo or fail a save
    const bobAgain = await call('/api/login', 'POST', { email: `zz-bob-${suffix}@example.test`, password: 'strong-password-123' });
    assert.equal(bobAgain.status, 200); P.bob.cookie = bobAgain.cookie;
    await pool.query('ALTER TABLE project_changes RENAME TO project_changes_off');
    try {
      const r = await save(P.bob, touch('pa', 'quiet'));
      assert.equal(r.status, 200, 'P17: save succeeds');
      assert.equal(find((await pool.query('SELECT data FROM workspaces WHERE user_id=$1', [biz])).rows[0].data.projects, 'pa').name, 'pa-quiet');
    } finally { await pool.query('ALTER TABLE project_changes_off RENAME TO project_changes'); }
  } finally {
    server?.kill();
    await pool.query('DELETE FROM organizations WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM workspace_registry WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
