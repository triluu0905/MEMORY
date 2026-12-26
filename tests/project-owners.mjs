import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';
import { prepareRows, putDocument, readDocument } from './helpers/workspace-rows.mjs';

// project-tasks step 5 (R1): several owners per project, last-owner rule, task clean-up on revoke. Disposable database only; schema.sql drops the one-owner index (step 6).
const proj = (id, extra = {}) => ({ id, name: id, status: 'active', samples: [], processes: [], children: [], ...extra });
test('several owners and task clean-up', async () => {
  const databaseUrl = testDatabaseUrl();
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-pa-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const userIds = [], orgIds = [];
  let server;
  try {
    await prepareRows(pool);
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
    for (const label of ['admin', 'alice', 'bob', 'carol', 'viewer', 'outsider']) people[label] = await person(label);
    const P = people;
    const org = randomUUID(); orgIds.push(org);
    const biz = randomUUID();
    const slug = `zz-${suffix}`.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
    await pool.query("INSERT INTO organizations(id,name) VALUES($1,'zz owners')", [org]);
    await pool.query("INSERT INTO organization_slugs(organization_id,slug,kind) VALUES($1,$2,'current')", [org, slug]);
    await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','zz',$2)", [biz, org]);
    await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'admin')", [org, P.admin.id]);
    for (const who of [P.alice, P.bob, P.carol, P.viewer]) await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'member')", [org, who.id]);
    for (const [who, role] of [[P.alice, 'editor'], [P.bob, 'editor'], [P.carol, 'editor'], [P.viewer, 'viewer']]) await pool.query('INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,$3)', [biz, who.id, role]);
    await putDocument(pool, biz, { projects: [], charts: [] });

    const url = path => `${path}${path.includes('?') ? '&' : '?'}workspace=${biz}`;
    const api = (who, method, path, payload) => call(url(path), method, payload, who.cookie);
    const save = async (who, change) => {
      const loaded = await api(who, 'GET', '/api/workspace');
      const data = structuredClone(loaded.data.data); change(data);
      return api(who, 'PUT', '/api/workspace', { data, revision: loaded.data.revision, baseHashes: loaded.data.hashes });
    };
    const find = (list, id) => { for (const item of list) { if (item.id === id) return item; const hit = find(item.children ?? [], id); if (hit) return hit; } return null; };
    const rows = async id => (await pool.query('SELECT user_id,role FROM project_members WHERE workspace_id=$1 AND project_id=$2 ORDER BY role,user_id', [biz, id])).rows;
    const owners = async id => (await rows(id)).filter(r => r.role === 'owner').map(r => r.user_id).sort();
    const setRole = (actor, projectId, who, role) => api(actor, 'PUT', '/api/project-members', { projectId, userId: who.id, role });
    const step = (id, assigneeIds) => ({ id, name: id, assigneeIds, due: null, taskNote: '' });
    const stored = async () => (await readDocument(pool, biz)).data;
    const assignees = async (pid, sid) => { const p = find((await stored()).projects, pid); return p.processes.flatMap(x => x.steps).find(s => s.id === sid).assigneeIds ?? []; };

    const withSteps = (id, steps, children = []) => proj(id, { processes: [{ id: `${id}-pr`, name: 'pr', steps }], children });
    // alice creates a project with a child; both carry tasks for bob and carol
    assert.equal((await save(P.alice, d => d.projects.push(withSteps('pa', [step('s1', []), step('s2', [])], [withSteps('pc', [step('c1', [])])])))).status, 200);
    assert.deepEqual(await owners('pa'), [P.alice.id]);

    // AC-20 / R4: promote an editor, the old owner stays owner
    assert.equal((await setRole(P.alice, 'pa', P.bob, 'editor')).status, 200);
    assert.equal((await setRole(P.alice, 'pa', P.bob, 'owner')).status, 200);
    assert.deepEqual(await owners('pa'), [P.alice.id, P.bob.id].sort(), 'two owner rows');
    assert.equal((await setRole(P.bob, 'pa', P.carol, 'editor')).status, 200, 'the new owner can grant');

    // AC-22: with two owners one can be demoted
    assert.equal((await setRole(P.bob, 'pa', P.alice, 'editor')).status, 200);
    assert.deepEqual(await owners('pa'), [P.bob.id]);
    // AC-21 / R5: the last owner cannot be demoted or removed, rows unchanged
    const before = JSON.stringify(await rows('pa'));
    for (const role of ['editor', 'none']) {
      const refused = await setRole(P.bob, 'pa', P.bob, role);
      assert.equal(refused.status, 400); assert.match(refused.data.error, /owner/);
    }
    assert.equal(JSON.stringify(await rows('pa')), before);
    assert.equal((await setRole(P.bob, 'pa', P.alice, 'owner')).status, 200);

    // AC-24 / R12: the admin has no owner row yet edits purpose and tasks
    assert.equal((await save(P.admin, d => { const p = find(d.projects, 'pa'); p.purpose = 'by admin'; p.processes[0].steps[0].assigneeIds = [P.bob.id, P.carol.id]; })).status, 200);
    assert.equal((await rows('pa')).some(r => r.user_id === P.admin.id), false);
    // AC-14 hint: a granted editor cannot change tasks
    assert.equal((await save(P.carol, d => { find(d.projects, 'pa').processes[0].steps[1].assigneeIds = [P.carol.id]; })).status, 403);
    // AC-11 / R2: a person who cannot edit the project cannot be given a step, even by the owner; nothing is saved
    const refusedAssign = await save(P.alice, d => { find(d.projects, 'pa').processes[0].steps[1].assigneeIds = [P.viewer.id]; });
    assert.equal(refusedAssign.status, 400); assert.match(refusedAssign.data.error, /cannot edit/);
    assert.deepEqual(await assignees('pa', 's2'), []);
    // same rule for a person who is not in the workspace at all
    const refusedOutsider = await save(P.alice, d => { find(d.projects, 'pa').processes[0].steps[1].assigneeIds = [P.outsider.id]; });
    assert.equal(refusedOutsider.status, 400); assert.match(refusedOutsider.data.error, /cannot edit/);
    assert.deepEqual(await assignees('pa', 's2'), []);
    assert.equal((await save(P.alice, d => { const p = find(d.projects, 'pc'); p.processes[0].steps[0].assigneeIds = [P.bob.id, P.carol.id]; })).status, 200);
    assert.equal((await save(P.alice, d => { find(d.projects, 'pa').processes[0].steps[1].assigneeIds = [P.carol.id, P.bob.id]; })).status, 200);

    // AC-30: revoke carol: removed from tasks of pa, bob stays, activity logged
    const revoke = await setRole(P.alice, 'pa', P.carol, 'none');
    assert.equal(revoke.status, 200);
    assert.deepEqual(await assignees('pa', 's1'), [P.bob.id]);
    assert.deepEqual(await assignees('pa', 's2'), [P.bob.id]);
    assert.equal((await stored()).log.some(entry => /pa/.test(entry.m) && entry.p === 'pa'), true, 'activity entry');
    // AC-31: pc is a sub-project of pa; grant carol on pc directly, then revoke on pa: she keeps pc's task
    assert.equal((await setRole(P.alice, 'pa', P.carol, 'editor')).status, 200);
    assert.equal((await setRole(P.alice, 'pc', P.carol, 'editor')).status, 200);
    assert.equal((await save(P.alice, d => { find(d.projects, 'pa').processes[0].steps[0].assigneeIds = [P.carol.id]; find(d.projects, 'pc').processes[0].steps[0].assigneeIds = [P.bob.id, P.carol.id]; })).status, 200);
    assert.equal((await setRole(P.alice, 'pa', P.carol, 'none')).status, 200);
    assert.deepEqual(await assignees('pa', 's1'), [], 'removed from pa');
    assert.equal((await assignees('pc', 'c1')).includes(P.carol.id), true, 'kept in pc, still editor there');
    // and a person with no right anywhere is removed from the sub-project too
    assert.equal((await setRole(P.alice, 'pc', P.carol, 'none')).status, 200);
    assert.equal((await assignees('pc', 'c1')).includes(P.carol.id), false);
    assert.equal((await assignees('pc', 'c1')).includes(P.bob.id), true);

    // AC-32: a revoke while another person saves: neither edit is lost
    assert.equal((await setRole(P.alice, 'pa', P.bob, 'editor')).status, 200);
    assert.equal((await save(P.alice, d => { find(d.projects, 'pa').processes[0].steps[1].assigneeIds = [P.bob.id]; })).status, 200);
    // The revoke edits pa's tasks too. When it lands between alice's load and her save, she is told (409) and saves again on the new copy.
    const rename = () => save(P.alice, d => { find(d.projects, 'pa').name = 'renamed during revoke'; });
    const [r1, r2] = await Promise.all([setRole(P.alice, 'pa', P.bob, 'none'), rename()]);
    assert.equal(r1.status, 200);
    if (r2.status !== 200) { assert.equal(r2.status, 409); assert.equal((await rename()).status, 200); }
    const after = await stored();
    assert.equal(find(after.projects, 'pa').name, 'renamed during revoke', 'concurrent edit kept');
    assert.deepEqual(await assignees('pa', 's2'), [], 'assignee removed');

    // Trash item 16: a step in the trash loses a person whose rights are revoked, so restoring it later does not fail the save.
    assert.equal((await setRole(P.alice, 'pa', P.bob, 'editor')).status, 200);
    assert.equal((await save(P.alice, d => { find(d.projects, 'pa').trash = [
      { id: 'tp1', kind: 'pstep', label: 'x', deletedAt: 1, deletedBy: { id: 'u', name: '' }, at: { index: 0, procId: 'none' }, item: step('t1', [P.bob.id]) },
      { id: 'tp2', kind: 'procedure', label: 'y', deletedAt: 1, deletedBy: { id: 'u', name: '' }, at: { index: 0 }, item: { id: 'trp', name: 'y', steps: [step('t2', [P.bob.id])] } },
    ]; })).status, 200);
    assert.equal((await setRole(P.alice, 'pa', P.bob, 'none')).status, 200);
    const trashed = find((await stored()).projects, 'pa').trash;
    assert.deepEqual(trashed[0].item.assigneeIds, [], 'pstep in trash stripped');
    assert.deepEqual(trashed[1].item.steps[0].assigneeIds, [], 'procedure in trash stripped');

    // AC-23 / R6: an owner leaves, another owner remains: project unchanged. Then the last owner leaves: admin takes over.
    assert.equal((await setRole(P.alice, 'pa', P.bob, 'owner')).status, 200);
    assert.deepEqual(await owners('pa'), [P.alice.id, P.bob.id].sort());
    assert.equal((await api(P.admin, 'DELETE', `/api/orgs/${slug}/members/${P.bob.id}`)).status, 200);
    assert.deepEqual(await owners('pa'), [P.alice.id], 'remaining owner keeps the project, admin not added');
    assert.equal((await api(P.admin, 'DELETE', `/api/orgs/${slug}/members/${P.alice.id}`)).status, 200);
    assert.deepEqual(await owners('pa'), [P.admin.id], 'no owner left: admin takes over');
  } finally {
    server?.kill();
    await pool.query('DELETE FROM organizations WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM workspace_registry WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
