import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';

// D-27 step 3: P21, P29 to P34. Per-project merge on concurrent saves. Disposable database only.
const proj = (id, extra = {}) => ({ id, name: id, status: 'active', samples: [], processes: [], children: [], ...extra });
test('per-project merge', async () => {
  const databaseUrl = testDatabaseUrl();
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-pa-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const userIds = [], orgIds = [];
  let server;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    server = spawn(process.execPath, ['dist-server/server/server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploadDir, PORT: String(port), NODE_ENV: 'development' }, stdio: 'ignore' });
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
    for (const label of ['admin', 'alice', 'bob', 'viewer']) people[label] = await person(label);
    const P = people;

    const org = randomUUID(); orgIds.push(org);
    const biz = randomUUID();
    await pool.query("INSERT INTO organizations(id,name) VALUES($1,'zz merge')", [org]);
    await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','zz',$2)", [biz, org]);
    await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'admin')", [org, P.admin.id]);
    for (const who of [P.alice, P.bob, P.viewer]) await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'member')", [org, who.id]);
    for (const [who, role] of [[P.alice, 'editor'], [P.bob, 'editor'], [P.viewer, 'viewer']]) await pool.query('INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,$3)', [biz, who.id, role]);
    await pool.query("INSERT INTO workspaces(user_id,data,revision) VALUES($1,$2,1)", [biz, JSON.stringify({ projects: [], charts: [] })]);

    const url = `/api/workspace?workspace=${biz}`;
    const snap = async who => { const r = await call(url, 'GET', undefined, who.cookie); assert.equal(r.status, 200); assert.ok(r.data.hashes, 'GET returns hashes'); return { data: structuredClone(r.data.data), revision: r.data.revision, hashes: r.data.hashes }; };
    const put = (who, s, change, withHashes = true) => { change(s.data); return call(url, 'PUT', { data: s.data, revision: s.revision, ...(withHashes ? { baseHashes: s.hashes } : {}) }, who.cookie); };
    const find = (list, id) => { for (const item of list) { if (item.id === id) return item; const hit = find(item.children ?? [], id); if (hit) return hit; } return null; };
    const blob = async () => (await pool.query('SELECT data, revision FROM workspaces WHERE user_id=$1', [biz])).rows[0];
    const ids = data => data.projects.map(p => p.id);

    // setup: alice owns pa, bob owns pb
    let s = await snap(P.alice);
    assert.equal((await put(P.alice, s, d => d.projects.push(proj('pa')))).status, 200);
    s = await snap(P.bob);
    assert.equal((await put(P.bob, s, d => d.projects.push(proj('pb')))).status, 200);

    // P21: both load, each edits their own project, both save
    let a = await snap(P.alice), b = await snap(P.bob);
    assert.equal((await put(P.alice, a, d => { find(d.projects, 'pa').name = 'A1'; })).status, 200);
    let r = await put(P.bob, b, d => { find(d.projects, 'pb').name = 'B1'; });
    assert.equal(r.status, 200, 'P21: second save merges');
    assert.deepEqual(r.data.stale, ['pa'], 'P21: client is told pa is newer on the server');
    let now = (await blob()).data;
    assert.equal(find(now.projects, 'pa').name, 'A1');
    assert.equal(find(now.projects, 'pb').name, 'B1');

    // D-69: bob keeps saving from the same tab, still holding the old pa
    b.revision = r.data.revision; b.hashes = r.data.hashes;
    r = await put(P.bob, b, d => { find(d.projects, 'pb').name = 'B1b'; });
    assert.equal(r.status, 200, 'D-69: second save after a merge');
    assert.deepEqual(r.data.stale, ['pa']);
    now = (await blob()).data;
    assert.equal(find(now.projects, 'pa').name, 'A1', 'D-69: the old pa is not written back');
    assert.equal(find(now.projects, 'pb').name, 'B1b');

    // P30: a stale copy of someone else's project never overwrites it
    b = await snap(P.bob);
    a = await snap(P.alice);
    assert.equal((await put(P.alice, a, d => { find(d.projects, 'pa').name = 'A2'; })).status, 200);
    assert.equal((await put(P.bob, b, d => { find(d.projects, 'pb').name = 'B2'; })).status, 200);
    now = (await blob()).data;
    assert.equal(find(now.projects, 'pa').name, 'A2', 'P30: pa keeps the newer server copy');
    assert.equal(find(now.projects, 'pb').name, 'B2');

    // P29: same project edited by two people from the same base: second is refused, nothing saved
    const adminSnap = await snap(P.admin);
    a = await snap(P.alice);
    assert.equal((await put(P.alice, a, d => { find(d.projects, 'pa').name = 'A3'; })).status, 200);
    let before = await blob();
    r = await put(P.admin, adminSnap, d => { find(d.projects, 'pa').name = 'admin'; });
    assert.equal(r.status, 409, 'P29');
    assert.deepEqual(r.data.conflicts, [{ id: 'pa', name: 'A3' }], 'P29: conflict names the project');
    assert.deepEqual(await blob(), before, 'P29: blob and revision unchanged');
    // identical edit from both sides is not a conflict
    a = await snap(P.alice);
    const adminSame = await snap(P.admin);
    assert.equal((await put(P.alice, a, d => { find(d.projects, 'pa').name = 'same'; })).status, 200);
    assert.equal((await put(P.admin, adminSame, d => { find(d.projects, 'pa').name = 'same'; })).status, 200, 'identical edits merge');

    // P31: delete versus edit, both orders
    let adminA = await snap(P.admin);
    a = await snap(P.alice);
    assert.equal((await put(P.alice, a, d => { d.projects = d.projects.filter(p => p.id !== 'pa'); })).status, 200);
    before = await blob();
    r = await put(P.admin, adminA, d => { find(d.projects, 'pa').name = 'late edit'; });
    assert.equal(r.status, 409, 'P31: edit of a deleted project');
    assert.deepEqual(await blob(), before);
    // a stale copy that did not touch pa does not bring it back
    const stale = await snap(P.bob);
    assert.ok(!ids(stale.data).includes('pa'));
    // re-create pa, then delete versus untouched copy
    a = await snap(P.alice);
    assert.equal((await put(P.alice, a, d => d.projects.push(proj('pa')))).status, 200);
    const bobHolds = await snap(P.bob);
    a = await snap(P.alice);
    assert.equal((await put(P.alice, a, d => { d.projects = d.projects.filter(p => p.id !== 'pa'); })).status, 200);
    assert.equal((await put(P.bob, bobHolds, d => { find(d.projects, 'pb').name = 'B3'; })).status, 200);
    now = (await blob()).data;
    assert.ok(!ids(now).includes('pa'), 'P31: no resurrection');
    // other order: edit saved first, delete second
    a = await snap(P.alice);
    assert.equal((await put(P.alice, a, d => d.projects.push(proj('pa')))).status, 200);
    a = await snap(P.alice);
    adminA = await snap(P.admin);
    assert.equal((await put(P.admin, adminA, d => { find(d.projects, 'pa').name = 'edited first'; })).status, 200);
    before = await blob();
    r = await put(P.alice, a, d => { d.projects = d.projects.filter(p => p.id !== 'pa'); });
    assert.equal(r.status, 409, 'P31: delete of a project edited meanwhile');
    assert.deepEqual(await blob(), before);

    // P32: concurrent new projects both survive, once each
    a = await snap(P.alice); b = await snap(P.bob);
    assert.equal((await put(P.alice, a, d => d.projects.push(proj('na')))).status, 200);
    assert.equal((await put(P.bob, b, d => d.projects.push(proj('nb')))).status, 200);
    now = (await blob()).data;
    assert.equal(ids(now).filter(id => id === 'na').length, 1);
    assert.equal(ids(now).filter(id => id === 'nb').length, 1);
    // same loads and saves again on a fresh pair give the same order
    const orderOne = ids(now);
    a = await snap(P.alice); b = await snap(P.bob);
    assert.deepEqual(ids(a.data), orderOne);

    // P33: a merge does not let someone change a project they do not hold
    a = await snap(P.alice); b = await snap(P.bob);
    assert.equal((await put(P.alice, a, d => d.projects.push(proj('aside')))).status, 200);
    before = await blob();
    r = await put(P.bob, b, d => { find(d.projects, 'pa').name = 'bob sneaks'; });
    assert.equal(r.status, 403, 'P33');
    assert.deepEqual(await blob(), before, 'P33: nothing saved');
    // viewer still cannot write on the merge path
    const v = await snap(P.viewer);
    a = await snap(P.alice);
    assert.equal((await put(P.alice, a, d => { find(d.projects, 'pa').name = 'A6'; })).status, 200);
    assert.equal((await put(P.viewer, v, d => { find(d.projects, 'pa').name = 'v'; })).status, 403);

    // P34: no base hashes and an old revision keeps the old 409 rule
    a = await snap(P.alice); b = await snap(P.bob);
    assert.equal((await put(P.alice, a, d => { find(d.projects, 'pa').name = 'A7'; })).status, 200);
    before = await blob();
    r = await put(P.bob, b, d => { find(d.projects, 'pb').name = 'B7'; }, false);
    assert.equal(r.status, 409, 'P34');
    assert.equal(r.data.conflicts, undefined);
    assert.deepEqual(await blob(), before);
    // fast path: current revision, no hashes needed
    b = await snap(P.bob);
    assert.equal((await put(P.bob, b, d => { find(d.projects, 'pb').name = 'B8'; }, false)).status, 200);
  } finally {
    server?.kill();
    await pool.query('DELETE FROM organizations WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM workspace_registry WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
