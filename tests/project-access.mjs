import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';

// D-27 step 2: P1 to P11. Who may change which project. Disposable database only.
const proj = (id, extra = {}) => ({ id, name: id, status: 'active', samples: [], processes: [], children: [], ...extra });
test('per-project write rules', async () => {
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
    for (const label of ['admin', 'alice', 'bob', 'viewer', 'outsider', 'owner', 'editor']) people[label] = await person(label);
    const P = people;

    const org = randomUUID(); orgIds.push(org);
    const biz = randomUUID();
    await pool.query("INSERT INTO organizations(id,name) VALUES($1,'zz lab')", [org]);
    await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','zz',$2)", [biz, org]);
    await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'admin')", [org, P.admin.id]);
    for (const who of [P.alice, P.bob, P.viewer]) await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'member')", [org, who.id]);
    for (const [who, role] of [[P.alice, 'editor'], [P.bob, 'editor'], [P.viewer, 'viewer']]) await pool.query('INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,$3)', [biz, who.id, role]);
    // legacy project: in the blob, no project_members row (pre-migration data)
    await pool.query("INSERT INTO workspaces(user_id,data,revision) VALUES($1,$2,1)", [biz, JSON.stringify({ projects: [proj('legacy')], charts: [] })]);

    const url = `/api/workspace?workspace=${biz}`;
    const get = who => call(url, 'GET', undefined, who.cookie);
    /** Load, change a deep copy, save. Returns the PUT response. */
    const edit = async (who, change) => {
      const loaded = await get(who);
      assert.equal(loaded.status, 200);
      const data = structuredClone(loaded.data.data);
      change(data);
      return call(url, 'PUT', { data, revision: loaded.data.revision }, who.cookie);
    };
    const find = (list, id) => { for (const item of list) { if (item.id === id) return item; const hit = find(item.children ?? [], id); if (hit) return hit; } return null; };
    const state = async () => (await pool.query('SELECT md5(data::text) AS h, revision FROM workspaces WHERE user_id=$1', [biz])).rows[0];
    const denied = async (who, change, label) => {
      const before = await state();
      const response = await edit(who, change);
      assert.equal(response.status, 403, `${label}: expected 403, got ${response.status}`);
      assert.deepEqual(await state(), before, `${label}: blob and revision must not change`);
    };
    const owners = async id => (await pool.query("SELECT user_id,role FROM project_members WHERE workspace_id=$1 AND project_id=$2 ORDER BY role", [biz, id])).rows;

    // P1: creator becomes owner; viewer cannot create
    assert.equal((await edit(P.alice, d => d.projects.push(proj('pa', { samples: [{ id: 'sa1', code: 'S1' }], children: [proj('pa1')] })))).status, 200);
    assert.deepEqual(await owners('pa'), [{ user_id: P.alice.id, role: 'owner' }]);
    assert.deepEqual(await owners('pa1'), [{ user_id: P.alice.id, role: 'owner' }], 'child created in the same save is owned by the creator');
    assert.equal((await edit(P.bob, d => d.projects.push(proj('pb')))).status, 200);
    assert.deepEqual(await owners('pb'), [{ user_id: P.bob.id, role: 'owner' }]);
    await denied(P.viewer, d => d.projects.push(proj('pv')), 'P1 viewer creates');
    assert.equal((await owners('pv')).length, 0);

    // P2: owner fields in the blob are rejected and never become the owner
    for (const field of ['owner', 'ownerId', 'members']) {
      const response = await edit(P.bob, d => d.projects.push(proj(`px-${field}`, { [field]: field === 'members' ? [P.alice.id] : P.alice.id })));
      assert.equal(response.status, 400, field);
    }
    const dup = await edit(P.bob, d => d.projects.push(proj('dupe'), proj('dupe')));
    assert.equal(dup.status, 400);

    // P3: every workspace member reads everything; outsiders get nothing
    const seen = (await get(P.bob)).data.data.projects.map(p => p.id);
    assert.ok(seen.includes('pa') && seen.includes('legacy'));
    assert.equal((await get(P.viewer)).status, 200);
    assert.equal((await get(P.outsider)).status, 403);

    // P4 and P5: bob (no right on pa) cannot change it in any way
    await denied(P.bob, d => { find(d.projects, 'pa').samples[0].code = 'HACK'; }, 'P4 edit content');
    await denied(P.bob, d => { find(d.projects, 'pa').name = 'new'; }, 'P5 rename');
    await denied(P.bob, d => { find(d.projects, 'pa').status = 'archived'; }, 'P5 status');
    await denied(P.bob, d => { find(d.projects, 'pa').archived = true; }, 'P5 archive');
    await denied(P.bob, d => { d.projects = d.projects.filter(p => p.id !== 'pa'); }, 'P5 delete');
    await denied(P.bob, d => { d.projects.reverse(); }, 'P5 reorder');
    await denied(P.bob, d => { find(d.projects, 'pb').children.push(d.projects.splice(d.projects.findIndex(p => p.id === 'pa'), 1)[0]); }, 'P5 move into own project');
    await denied(P.bob, d => { const pa1 = find(d.projects, 'pa').children.pop(); d.projects.push(pa1); }, 'P5 move out');
    // P6: indirect edits
    await denied(P.bob, d => { find(d.projects, 'pa').children.push(proj('sneak')); }, 'P6 sub-project');
    await denied(P.bob, d => { find(d.projects, 'pa').samples.push({ id: 'sx', code: 'X' }); }, 'P6 sample');
    await denied(P.bob, d => { find(d.projects, 'pa').processes.push({ id: 'pr', steps: [] }); }, 'P6 process');
    await denied(P.bob, d => { find(d.projects, 'pa').note = 'n'; }, 'P6 note');
    await denied(P.bob, d => { find(d.projects, 'pa').attachments = [{ name: 'x.pdf', file: 'f' }]; }, 'P6 attachment');
    // P7: one valid change plus one invalid change rejects everything
    await denied(P.bob, d => { d.projects.push(proj('pb-new')); find(d.projects, 'pa').name = 'hack'; }, 'P7 mixed');
    assert.equal(find((await get(P.bob)).data.data.projects, 'pb-new'), null);
    // stale revision is a 409, not a 403
    const stale = await get(P.bob);
    await edit(P.bob, d => { find(d.projects, 'pb').name = 'pb2'; });
    assert.equal((await call(url, 'PUT', { data: stale.data.data, revision: stale.data.revision }, P.bob.cookie)).status, 409);

    // P8: a granted editor edits exactly that project (grant endpoint is step 4, so the row is inserted directly)
    await pool.query("INSERT INTO project_members(workspace_id,project_id,user_id,role,granted_by) VALUES($1,'pa',$2,'editor',$3)", [biz, P.bob.id, P.alice.id]);
    assert.equal((await edit(P.bob, d => { find(d.projects, 'pa').name = 'edited by bob'; })).status, 200);
    assert.equal((await edit(P.bob, d => { find(d.projects, 'pa').samples[0].code = 'S1b'; })).status, 200);
    await denied(P.bob, d => { find(d.projects, 'legacy').name = 'x'; }, 'P8 other project');
    await denied(P.bob, d => { d.projects = d.projects.filter(p => p.id !== 'pa'); }, 'P8 editor cannot delete');
    // sub-project made by the editor under pa: inherits pa, owned by the editor, pa owner edits it too
    assert.equal((await edit(P.bob, d => find(d.projects, 'pa').children.push(proj('pa2')))).status, 200);
    assert.deepEqual(await owners('pa2'), [{ user_id: P.bob.id, role: 'owner' }]);
    assert.equal((await edit(P.alice, d => { find(d.projects, 'pa2').name = 'alice edits child'; })).status, 200);
    // an owner can delete a project of their own
    assert.equal((await edit(P.alice, d => { find(d.projects, 'pa').children = find(d.projects, 'pa').children.filter(c => c.id !== 'pa2'); })).status, 200);
    assert.equal((await owners('pa2')).length, 0, 'removed project leaves no member rows');

    // P9: admin edits anything, including a legacy project with no rows; alice cannot touch the legacy project
    assert.equal((await edit(P.admin, d => { find(d.projects, 'legacy').name = 'admin edit'; find(d.projects, 'pa').name = 'admin edit 2'; })).status, 200);
    await denied(P.alice, d => { find(d.projects, 'legacy').name = 'alice edit'; }, 'P9 legacy project, non-admin');
    // P10: inheritance and moves between parents with different owners
    assert.equal((await edit(P.alice, d => find(d.projects, 'pa').children.push(proj('pa3')))).status, 200);
    await denied(P.alice, d => { const moved = find(d.projects, 'pa').children.pop(); find(d.projects, 'pb').children.push(moved); }, 'P10 move into a parent alice cannot edit');
    await pool.query("INSERT INTO project_members(workspace_id,project_id,user_id,role) VALUES($1,'pb',$2,'editor')", [biz, P.alice.id]);
    assert.equal((await edit(P.alice, d => { const moved = find(d.projects, 'pa').children.pop(); find(d.projects, 'pb').children.push(moved); })).status, 200, 'rights on both sides allow the move');
    // moving out of a parent the mover cannot edit
    assert.equal((await edit(P.admin, d => d.projects.push(proj('padm', { children: [proj('padm1')] })))).status, 200);
    await denied(P.bob, d => { const moved = find(d.projects, 'padm').children.pop(); find(d.projects, 'pb').children.push(moved); }, 'P10 move out of a parent bob cannot edit');
    // bob owns pb, so he may move its (inherited) children out of it
    assert.equal((await edit(P.bob, d => { const moved = find(d.projects, 'pb').children.pop(); d.projects.push(moved); })).status, 200);
    // P11: id of an existing project cannot be claimed; a new project is owned by whoever saves, not by the blob
    await denied(P.bob, d => { d.projects = d.projects.filter(p => p.id !== 'legacy'); d.projects.push(proj('legacy', { name: 'mine now' })); }, 'P11 reuse id');
    assert.deepEqual(await owners('legacy'), []);
    assert.equal((await edit(P.bob, d => d.projects.push(proj('pb-fresh')))).status, 200);
    assert.deepEqual(await owners('pb-fresh'), [{ user_id: P.bob.id, role: 'owner' }]);
    // reorder of own project among strangers' projects is allowed
    assert.equal((await edit(P.bob, d => { const mine = d.projects.splice(d.projects.findIndex(p => p.id === 'pb-fresh'), 1)[0]; d.projects.unshift(mine); })).status, 200);

    // project_state follows the blob
    const stored = (await pool.query("SELECT count(*)::int AS n FROM project_state WHERE workspace_id=$1 AND project_id='pb-fresh'", [biz])).rows[0].n;
    assert.equal(stored, 1);

    // P9: a member removed from the workspace loses access; a suspended business is read only for everyone
    await pool.query('DELETE FROM workspace_members WHERE workspace_owner_id=$1 AND user_id=$2', [biz, P.bob.id]);
    assert.equal((await edit(P.alice, d => { find(d.projects, 'pb-fresh').name = 'x'; })).status, 403);
    assert.equal((await get(P.bob)).status, 403);
    await pool.query("UPDATE organizations SET status='suspended' WHERE id=$1", [org]);
    for (const who of [P.admin, P.alice]) { const loaded = await get(who); assert.equal(loaded.status, 200); assert.equal((await call(url, 'PUT', { data: loaded.data.data, revision: loaded.data.revision }, who.cookie)).status, 403); }

    // personal workspace: the owner edits everything; an invited editor creates but cannot change the owner's projects
    const mine = `/api/workspace?workspace=${P.owner.id}`;
    const ownGet = who => call(mine, 'GET', undefined, who.cookie);
    const ownEdit = async (who, change) => { const loaded = await ownGet(who); const data = structuredClone(loaded.data.data ?? { projects: [], charts: [] }); change(data); return call(mine, 'PUT', { data, revision: loaded.data.revision }, who.cookie); };
    await call('/api/workspace', 'GET', undefined, P.owner.cookie);
    await pool.query("INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,'editor'),($1,$3,'viewer') ON CONFLICT DO NOTHING", [P.owner.id, P.editor.id, P.viewer.id]);
    assert.equal((await ownEdit(P.owner, d => d.projects.push(proj('o1')))).status, 200);
    assert.equal((await ownEdit(P.editor, d => d.projects.push(proj('e1')))).status, 200);
    assert.equal((await ownEdit(P.editor, d => { find(d.projects, 'o1').name = 'x'; })).status, 403);
    assert.equal((await ownEdit(P.editor, d => { find(d.projects, 'e1').name = 'mine'; })).status, 200);
    assert.equal((await ownEdit(P.owner, d => { find(d.projects, 'e1').name = 'owner edits'; })).status, 200);
    assert.equal((await ownEdit(P.viewer, d => d.projects.push(proj('v1')))).status, 403);
  } finally {
    server?.kill();
    await pool.query('DELETE FROM organizations WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM workspace_registry WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
