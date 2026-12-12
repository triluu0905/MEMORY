import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';

// D-27 step 4: P12, P13, P15, P24, P25. Grants, access requests, follows, hand-over when a person leaves. Disposable database only.
const proj = (id, extra = {}) => ({ id, name: id, status: 'active', samples: [], processes: [], children: [], ...extra });
test('grants and requests', async () => {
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
    for (const label of ['admin', 'alice', 'bob', 'carol', 'viewer', 'eve', 'solo', 'ed']) people[label] = await person(label);
    const P = people;
    const org = randomUUID(), org2 = randomUUID(); orgIds.push(org, org2);
    const biz = randomUUID(), biz2 = randomUUID();
    const slug = `zz-${suffix}`.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
    await pool.query("INSERT INTO organizations(id,name) VALUES($1,'zz grants'),($2,'zz other')", [org, org2]);
    await pool.query("INSERT INTO organization_slugs(organization_id,slug,kind) VALUES($1,$2,'current')", [org, slug]);
    await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','zz',$3),($2,'business','zz2',$4)", [biz, biz2, org, org2]);
    await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'admin'),($3,$4,'admin')", [org, P.admin.id, org2, P.eve.id]);
    for (const who of [P.alice, P.bob, P.carol, P.viewer]) await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'member')", [org, who.id]);
    for (const [who, role] of [[P.alice, 'editor'], [P.bob, 'editor'], [P.carol, 'editor'], [P.viewer, 'viewer']]) await pool.query('INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,$3)', [biz, who.id, role]);
    await pool.query("INSERT INTO workspaces(user_id,data,revision) VALUES($1,$2,1),($3,$2,1)", [biz, JSON.stringify({ projects: [], charts: [] }), biz2]);

    const url = (path, ws = biz) => `${path}${path.includes('?') ? '&' : '?'}workspace=${ws}`;
    const api = (who, method, path, payload, ws = biz) => call(url(path, ws), method, payload, who.cookie);
    const save = async (who, change, ws = biz) => {
      const loaded = await api(who, 'GET', '/api/workspace', undefined, ws);
      const data = structuredClone(loaded.data.data); change(data);
      return api(who, 'PUT', '/api/workspace', { data, revision: loaded.data.revision, baseHashes: loaded.data.hashes }, ws);
    };
    const find = (list, id) => { for (const item of list) { if (item.id === id) return item; const hit = find(item.children ?? [], id); if (hit) return hit; } return null; };
    const rename = (id, name) => d => { find(d.projects, id).name = name; };
    const rows = async id => (await pool.query('SELECT user_id,role FROM project_members WHERE workspace_id=$1 AND project_id=$2 ORDER BY role,user_id', [biz, id])).rows;
    const roleOf = async (id, who) => (await rows(id)).find(r => r.user_id === who.id)?.role ?? null;

    assert.equal((await save(P.alice, d => d.projects.push(proj('pa', { children: [proj('pa1')] })))).status, 200);
    assert.equal((await save(P.bob, d => d.projects.push(proj('pb')))).status, 200);

    // P12: grant, change, revoke
    assert.equal((await save(P.bob, rename('pa', 'x'))).status, 403);
    assert.equal((await api(P.alice, 'PUT', '/api/project-members', { projectId: 'pa', userId: P.bob.id, role: 'editor' })).status, 200);
    assert.equal((await save(P.bob, rename('pa', 'by bob'))).status, 200, 'granted editor can edit');
    assert.equal((await save(P.bob, rename('pa1', 'child by bob'))).status, 200, 'grant covers sub-projects');
    assert.equal((await api(P.bob, 'PUT', '/api/project-members', { projectId: 'pa', userId: P.carol.id, role: 'editor' })).status, 403, 'an editor cannot grant (T4)');
    const shown = await api(P.carol, 'GET', '/api/projects/access?project=pa1');
    assert.equal(shown.status, 200);
    assert.deepEqual(shown.data.members.map(m => [m.projectId, m.role, m.inherited]).sort(), [['pa', 'editor', true], ['pa', 'owner', true], ['pa1', 'owner', false]].sort());
    assert.equal(shown.data.members.every(m => !('email' in m)), true, 'no email in the list');
    assert.equal((await api(P.alice, 'PUT', '/api/project-members', { projectId: 'pa', userId: P.bob.id, role: 'none' })).status, 200);
    assert.equal((await save(P.bob, rename('pa', 'after revoke'))).status, 403, 'revoke takes effect on the next save');
    assert.equal((await api(P.alice, 'PUT', '/api/project-members', { projectId: 'pa', userId: P.eve.id, role: 'editor' })).status, 404, 'outsider: not found');
    assert.equal((await api(P.alice, 'PUT', '/api/project-members', { projectId: 'pa', userId: P.viewer.id, role: 'editor' })).status, 400, 'viewer cannot be granted');
    assert.equal((await api(P.alice, 'PUT', '/api/project-members', { projectId: 'nope', userId: P.bob.id, role: 'editor' })).status, 404);
    assert.equal((await api(P.alice, 'PUT', '/api/project-members', { projectId: 'pa', userId: P.alice.id, role: 'none' })).status, 400, 'cannot drop the last owner');
    assert.equal((await api(P.alice, 'PUT', '/api/project-members', { projectId: 'pa', userId: P.bob.id, role: 'owner' })).status, 200, 'second owner');
    assert.equal(await roleOf('pa', P.bob), 'owner'); assert.equal(await roleOf('pa', P.alice), 'owner', 'the first owner stays owner (R4)');
    assert.equal((await api(P.bob, 'PUT', '/api/project-members', { projectId: 'pa', userId: P.alice.id, role: 'editor' })).status, 200);
    assert.equal((await api(P.bob, 'PUT', '/api/project-members', { projectId: 'pa', userId: P.alice.id, role: 'owner' })).status, 200);
    assert.equal((await api(P.admin, 'PUT', '/api/project-members', { projectId: 'pb', userId: P.carol.id, role: 'editor' })).status, 200, 'business admin may grant on any project');
    assert.equal((await api(P.admin, 'PUT', '/api/project-members', { projectId: 'pb', userId: P.carol.id, role: 'none' })).status, 200);

    // P15: request, one pending per pair, owner decides
    let r = await api(P.carol, 'POST', '/api/project-access-requests', { projectId: 'pb' });
    assert.equal(r.status, 200); const requestId = r.data.id;
    const note = (await pool.query("SELECT user_id, payload FROM notifications WHERE kind='access_request' AND payload->>'requestId'=$1", [requestId])).rows;
    assert.equal(note.length, 1); assert.equal(note[0].user_id, P.bob.id, 'owner is notified');
    assert.equal(note[0].payload.projectId, 'pb');
    assert.equal((await api(P.carol, 'POST', '/api/project-access-requests', { projectId: 'pb' })).status, 409, 'one pending request per pair');
    assert.equal((await api(P.carol, 'PUT', `/api/project-access-requests/${requestId}`, { decision: 'approve' })).status, 403, 'no self approval');
    assert.equal((await api(P.alice, 'PUT', `/api/project-access-requests/${requestId}`, { decision: 'approve' })).status, 403, 'not the owner');
    assert.equal(await roleOf('pb', P.carol), null);
    assert.equal((await api(P.eve, 'PUT', `/api/project-access-requests/${requestId}`, { decision: 'approve' }, biz2)).status, 404, 'other business: not found');
    assert.equal((await api(P.viewer, 'POST', '/api/project-access-requests', { projectId: 'pb' })).status, 403, 'viewer cannot ask');
    assert.equal((await api(P.bob, 'POST', '/api/project-access-requests', { projectId: 'pb' })).status, 409, 'owner cannot ask');
    assert.equal((await api(P.bob, 'PUT', `/api/project-access-requests/${requestId}`, { decision: 'approve' })).status, 200);
    assert.equal(await roleOf('pb', P.carol), 'editor');
    assert.equal((await api(P.bob, 'PUT', `/api/project-access-requests/${requestId}`, { decision: 'reject' })).status, 409, 'already decided');
    assert.equal((await save(P.carol, rename('pb', 'carol now'))).status, 200);
    await api(P.bob, 'PUT', '/api/project-members', { projectId: 'pb', userId: P.carol.id, role: 'none' });
    r = await api(P.carol, 'POST', '/api/project-access-requests', { projectId: 'pb' });
    assert.equal(r.status, 200);
    assert.equal((await api(P.bob, 'PUT', `/api/project-access-requests/${r.data.id}`, { decision: 'reject' })).status, 200);
    assert.equal(await roleOf('pb', P.carol), null, 'reject creates no row');
    // request on a child goes to the owner of the nearest owned ancestor
    r = await api(P.carol, 'POST', '/api/project-access-requests', { projectId: 'pa1' });
    assert.equal(r.status, 200);
    assert.equal((await pool.query("SELECT user_id FROM notifications WHERE payload->>'requestId'=$1", [r.data.id])).rows[0].user_id, P.alice.id);
    const listed = await api(P.alice, 'GET', '/api/project-access-requests');
    assert.deepEqual(listed.data.requests.map(q => [q.projectId, q.canDecide]), [['pa1', true]]);

    // follows
    assert.equal((await api(P.carol, 'PUT', '/api/project-follows', { projectId: 'pb', follow: true })).status, 200);
    assert.deepEqual((await api(P.carol, 'GET', '/api/project-follows')).data.projectIds, ['pb']);
    assert.equal((await api(P.carol, 'PUT', '/api/project-follows', { projectId: 'nope' })).status, 404);

    // P25: another business reaches nothing, whatever it knows
    for (const [method, path, payload] of [['GET', '/api/projects/access?project=pa'], ['PUT', '/api/project-members', { projectId: 'pa', userId: P.eve.id, role: 'editor' }], ['POST', '/api/project-access-requests', { projectId: 'pa' }], ['PUT', '/api/project-follows', { projectId: 'pa' }], ['GET', '/api/project-access-requests'], ['PUT', `/api/project-access-requests/${requestId}`, { decision: 'approve' }]]) {
      assert.equal((await api(P.eve, method, path, payload)).status, 403, `P25 ${method} ${path}`);
    }
    for (const [method, path, payload] of [['GET', '/api/projects/access?project=pa'], ['PUT', '/api/project-members', { projectId: 'pa', userId: P.eve.id, role: 'editor' }], ['POST', '/api/project-access-requests', { projectId: 'pa' }], ['PUT', '/api/project-follows', { projectId: 'pa' }]]) {
      assert.equal((await api(P.eve, method, path, payload, biz2)).status, 404, `P25 own workspace, foreign project id: ${method} ${path}`);
    }
    assert.equal(await roleOf('pa', P.eve), null);

    // P24: limits
    assert.equal((await save(P.admin, d => { for (let i = 0; i < 12; i++) d.projects.push(proj(`m${i}`)); })).status, 200);
    const codes = [];
    for (let i = 0; i < 12; i++) codes.push((await api(P.carol, 'POST', '/api/project-access-requests', { projectId: `m${i}` })).status);
    assert.equal(codes.filter(c => c === 200).length <= 8, true, 'hourly request cap (10 including earlier ones)');
    assert.equal(codes.at(-1), 429);
    const queued = (await pool.query("SELECT count(*)::int AS n FROM notifications WHERE payload->>'requesterId'=$1", [P.carol.id])).rows[0].n;
    assert.equal(queued <= 10, true, 'notifications do not exceed the cap');
    const spam = [];
    for (let i = 0; i < 62; i++) spam.push((await api(P.admin, 'PUT', '/api/project-follows', { projectId: 'pa', follow: i % 2 === 0 })).status);
    assert.equal(spam.at(-1), 429, 'change rate limit');

    // P13: leaving hands projects over
    assert.equal((await api(P.admin, 'DELETE', `/api/orgs/${slug}/members/${P.bob.id}`)).status, 200);
    assert.equal(await roleOf('pb', P.admin), 'owner', 'admin takes over');
    assert.equal((await rows('pb')).filter(x => x.role === 'owner').length, 1);
    assert.equal((await pool.query('SELECT 1 FROM project_members WHERE workspace_id=$1 AND user_id=$2', [biz, P.bob.id])).rows.length, 0);
    const lone = await api(P.admin, 'DELETE', `/api/orgs/${slug}/members/${P.admin.id}`);
    assert.equal(lone.status, 409, 'last admin cannot leave');
    assert.equal(await roleOf('pb', P.admin), 'owner');
    // personal workspace: owner removes an editor who owns a project
    await pool.query("INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,'editor')", [P.solo.id, P.ed.id]);
    const solo = P.solo.id;
    const own = async (who, d) => { const l = await call(`/api/workspace?workspace=${solo}`, 'GET', undefined, who.cookie); const data = structuredClone(l.data.data ?? { projects: [], charts: [] }); d(data); return call(`/api/workspace?workspace=${solo}`, 'PUT', { data, revision: l.data.revision, baseHashes: l.data.hashes ?? {} }, who.cookie); };
    assert.equal((await own(P.ed, d => d.projects.push(proj('pe')))).status, 200);
    assert.equal((await pool.query("SELECT role FROM project_members WHERE workspace_id=$1 AND project_id='pe' AND user_id=$2", [solo, P.ed.id])).rows[0]?.role, 'owner');
    assert.equal((await call(`/api/workspaces/${solo}/members/${P.ed.id}`, 'DELETE', undefined, P.solo.cookie)).status, 200);
    assert.equal((await pool.query("SELECT user_id FROM project_members WHERE workspace_id=$1 AND project_id='pe' AND role='owner'", [solo])).rows[0]?.user_id, solo, 'personal owner takes over');
  } finally {
    server?.kill();
    await pool.query('DELETE FROM organizations WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM workspace_registry WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
