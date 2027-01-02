import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';

// Slice 0: access rules for personal and business workspaces. Business rows are inserted with SQL
// because the business endpoints do not exist yet.
const EMPTY = { projects: [], charts: [] };
test('workspace access rules', async () => {
  const databaseUrl = testDatabaseUrl();
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-access-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const userIds = [];
  const orgIds = [];
  let server;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    server = spawn(process.execPath, ['dist-server/server/server.js'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploadDir, PORT: String(port), NODE_ENV: 'development' },
      stdio: 'ignore'
    });
    let ready = false;
    for (let attempt = 0; attempt < 40 && !ready; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${server.exitCode}`);
      try { ready = (await fetch(`${base}/api/health`)).ok; } catch { await new Promise(resolve => setTimeout(resolve, 100)); }
    }
    assert.ok(ready);

    async function call(path, method = 'GET', payload, cookie) {
      const headers = {};
      if (cookie) headers.cookie = cookie;
      if (payload !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(base + path, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
      return { status: response.status, data: await response.json().catch(() => null), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    }
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    async function person(label) {
      const response = await call('/api/register', 'POST', { name: label, email: `${label}-${suffix}@example.test`, password: 'strong-password-123' });
      assert.equal(response.status, 200);
      userIds.push(response.data.user.id);
      await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [response.data.user.id]); // D-33: sensitive actions need a verified email
      return { id: response.data.user.id, cookie: response.cookie };
    }
    async function organization(status = 'active') {
      const id = randomUUID();
      orgIds.push(id);
      await pool.query('INSERT INTO organizations(id,name,status) VALUES($1,$2,$3)', [id, `Org ${id.slice(0, 4)}`, status]);
      const workspaceId = randomUUID();
      await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','Lab space',$2)", [workspaceId, id]);
      return { id, workspaceId };
    }
    const join_ = (org, user, role) => pool.query('INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,$3)', [org.id, user.id, role]);

    const admin = await person('admin'), member = await person('member'), viewer = await person('viewer');
    const outsider = await person('outsider'), sysadmin = await person('sysadmin'), otherAdmin = await person('other');
    await pool.query('UPDATE users SET is_system_admin=true WHERE id=$1', [sysadmin.id]);
    const lab = await organization(), otherLab = await organization();
    await join_(lab, admin, 'admin'); await join_(lab, member, 'member'); await join_(lab, viewer, 'member');
    await join_(otherLab, otherAdmin, 'admin');
    await pool.query("INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,'viewer')", [lab.workspaceId, viewer.id]);
    const url = `/api/workspace?workspace=${lab.workspaceId}`;

    // Personal workspace behaves as before.
    const own = await call('/api/workspace', 'GET', undefined, admin.cookie);
    assert.equal(own.status, 200);
    assert.equal(own.data.workspaceId, admin.id);
    assert.equal(own.data.role, 'owner');

    // Organization admin reads and edits the business workspace, with the revision lock intact.
    const first = await call(url, 'GET', undefined, admin.cookie);
    assert.equal(first.status, 200);
    assert.equal(first.data.workspaceId, lab.workspaceId);
    const saved = await call(url, 'PUT', { data: EMPTY, revision: first.data.revision }, admin.cookie);
    assert.equal(saved.status, 200);
    assert.equal((await call(url, 'PUT', { data: EMPTY, revision: first.data.revision }, admin.cookie)).status, 409);

    // Plain member without a workspace role: no access. With viewer role: read only.
    assert.equal((await call(url, 'GET', undefined, member.cookie)).status, 403);
    assert.equal((await call(url, 'GET', undefined, viewer.cookie)).status, 200);
    assert.equal((await call(url, 'PUT', { data: EMPTY, revision: saved.data.revision }, viewer.cookie)).status, 403);

    // Outsiders, a system admin, an admin of another business, and bad ids get nothing.
    for (const who of [outsider, sysadmin, otherAdmin]) {
      assert.equal((await call(url, 'GET', undefined, who.cookie)).status, 403);
      assert.equal((await call(url, 'PUT', { data: EMPTY, revision: saved.data.revision }, who.cookie)).status, 403);
    }
    assert.equal((await call(`/api/workspace?workspace=${randomUUID()}`, 'GET', undefined, admin.cookie)).status, 403);
    assert.equal((await call('/api/workspace?workspace=not-a-uuid', 'GET', undefined, admin.cookie)).status, 403);
    assert.equal((await call(`/api/workspace?workspace=${outsider.id}`, 'GET', undefined, admin.cookie)).status, 403);

    // Personal member and invitation endpoints do not apply to a business workspace.
    assert.equal((await call(`/api/workspaces/${lab.workspaceId}/members`, 'GET', undefined, admin.cookie)).status, 403);

    // The sidebar list names projects of my own places only, and only those I made, own or follow.
    await pool.query("INSERT INTO organization_slugs(slug,organization_id,kind) VALUES($1,$2,'current')", [`side-${lab.id.slice(0, 8)}`, lab.id]);
    await pool.query(`INSERT INTO projects(workspace_id,id,parent_id,position,hash,data) VALUES($1,'seen',NULL,0,'h','{"name":"Seen"}'),($1,'unseen',NULL,1,'h','{"name":"Unseen"}')`, [lab.workspaceId]);
    await pool.query("INSERT INTO project_follows(workspace_id,project_id,user_id) VALUES($1,'seen',$2)", [lab.workspaceId, viewer.id]);
    const places = async (who) => (await call('/api/sidebar-projects', 'GET', undefined, who.cookie)).data.places;
    const labOf = async (who) => (await places(who)).find((place) => place.id === lab.workspaceId);
    assert.deepEqual((await labOf(viewer)).projects.map((p) => [p.name, p.edit]), [['Seen', false]]);
    assert.deepEqual((await labOf(admin)).projects, []);
    for (const who of [member, outsider, sysadmin, otherAdmin]) assert.equal(await labOf(who), undefined);
    assert.equal((await call('/api/sidebar-projects')).status, 401);
    await pool.query('DELETE FROM projects WHERE workspace_id=$1', [lab.workspaceId]);

    // A suspended business is read only, even for its admin.
    await pool.query("UPDATE organizations SET status='suspended' WHERE id=$1", [lab.id]);
    assert.equal((await call(url, 'GET', undefined, admin.cookie)).status, 200);
    assert.equal((await call(url, 'PUT', { data: EMPTY, revision: saved.data.revision }, admin.cookie)).status, 403);

    // Deleting a user removes the personal workspace data and nothing of the business.
    await call('/api/workspace', 'PUT', { data: EMPTY, revision: own.data.revision }, outsider.cookie);
    await pool.query('DELETE FROM users WHERE id=$1', [outsider.id]);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM workspace_registry WHERE id=$1', [outsider.id])).rows[0].n, 0);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM workspaces WHERE user_id=$1', [outsider.id])).rows[0].n, 0);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM workspace_registry WHERE id=$1', [lab.workspaceId])).rows[0].n, 1);
  } finally {
    server?.kill();
    await pool.query('DELETE FROM organizations WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
