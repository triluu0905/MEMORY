import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';

// D-92: one shared invite link per business. Disposable database only.
test('business shared invite link flow', async () => {
  const databaseUrl = testDatabaseUrl();
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const port = 25000 + Math.floor(Math.random() * 10000), base = `http://127.0.0.1:${port}`;
  let server;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    server = spawn(process.execPath, ['dist-server/server/server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: await mkdtemp(join(tmpdir(), 'memory-bsl-')), PORT: String(port), NODE_ENV: 'development' }, stdio: 'ignore' });
    let ready = false;
    for (let i = 0; i < 40 && !ready; i += 1) { try { ready = (await fetch(`${base}/api/health`)).ok; } catch { await new Promise(r => setTimeout(r, 100)); } }
    assert.ok(ready);
    const call = async (path, method = 'GET', payload, cookie) => {
      const headers = cookie ? { cookie } : {};
      if (payload !== undefined) headers['content-type'] = 'application/json';
      const r = await fetch(base + path, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
      return { status: r.status, data: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] };
    };
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const person = async label => {
      const r = await call('/api/register', 'POST', { name: label, email: `zz-${label}-${suffix}@example.test`, password: 'strong-password-123' });
      assert.equal(r.status, 200);
      await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [r.data.user.id]);
      return { id: r.data.user.id, cookie: r.cookie };
    };
    const owner = await person('owner'), guest = await person('guest'), guest2 = await person('guest2');
    const slug = `zz-sl-${Date.now().toString(36)}`;
    assert.equal((await call('/api/orgs', 'POST', { name: 'Lab', slug }, owner.cookie)).status, 201);
    const url = `/api/orgs/${slug}/share-link`;
    const preview = (token, who) => call('/api/org-share-links/preview', 'POST', { token }, who.cookie);
    const accept = (token, who) => call('/api/org-share-links/accept', 'POST', { token }, who.cookie);

    assert.equal((await call(url, 'POST', { role: 'member' }, guest.cookie)).status, 404, 'outsider');
    assert.equal((await call(url, 'POST', { role: 'editor' }, owner.cookie)).status, 400);
    const first = await call(url, 'POST', { role: 'member' }, owner.cookie);
    assert.equal(first.status, 201);
    let token = new URL(first.data.link).searchParams.get('join');
    assert.equal((await call(url, 'GET', undefined, owner.cookie)).data.link.role, 'member');
    assert.equal((await preview(token, guest)).data.role, 'member');
    assert.equal((await accept(token, guest)).status, 200);
    assert.equal((await accept(token, guest2)).status, 200, 'many uses');

    // D-93: the lab has one team, so a plain member joins it at once; with more teams the admin assigns people.
    const teamsOf = async who => (await call(`/api/orgs/${slug}`, 'GET', undefined, who.cookie)).data.workspaces;
    const [only] = await teamsOf(guest);
    assert.equal(only.role, 'editor', 'joined the only team');
    assert.equal((await call(`/api/workspace?workspace=${only.id}`, 'GET', undefined, guest.cookie)).status, 200);
    const second = await call(`/api/orgs/${slug}/workspaces`, 'POST', { name: 'Team B' }, owner.cookie);
    const third = await person('third'), teamB = `/api/orgs/${slug}/workspaces/${second.data.id}/members`;
    assert.equal((await accept(token, third)).status, 200);
    assert.deepEqual(await teamsOf(third), [], 'several teams: waits for the admin');
    assert.equal((await call(teamB, 'POST', { userId: third.id, role: 'editor' }, owner.cookie)).status, 200);
    assert.deepEqual((await teamsOf(third)).map(w => w.id), [second.data.id]);
    assert.equal((await call(`/api/workspace?workspace=${only.id}`, 'GET', undefined, third.cookie)).status, 403, 'other team stays closed');
    assert.equal((await call(`/api/workspace?workspace=${second.data.id}`, 'GET', undefined, guest.cookie)).status, 403, 'other team stays closed');
    assert.equal((await call(`${teamB}/${third.id}`, 'DELETE', {}, owner.cookie)).status, 200);
    assert.deepEqual(await teamsOf(third), []);
    // An admin of a lab with one team keeps that team when made a plain member.
    assert.equal((await call(`/api/orgs/${slug}/workspaces/${second.data.id}`, 'DELETE', { confirmName: 'Team B' }, owner.cookie)).status, 200);
    for (const role of ['admin', 'member']) assert.equal((await call(`/api/orgs/${slug}/members/${third.id}`, 'PATCH', { role }, owner.cookie)).status, 200);
    assert.deepEqual((await teamsOf(third)).map(w => w.id), [only.id]);
    // The demotion above revoked the link.
    const again = await call(url, 'POST', { role: 'member' }, owner.cookie);
    token = new URL(again.data.link).searchParams.get('join');
    assert.equal((await accept(token, owner)).status, 200);
    assert.equal((await pool.query('SELECT m.role FROM organization_members m WHERE m.user_id=$1', [owner.id])).rows[0].role, 'admin', 'existing role kept');
    assert.equal((await call(url, 'GET', undefined, guest.cookie)).status, 403, 'member cannot manage');

    // Each lab chooses how its members see dates; only an admin changes it.
    const org = `/api/orgs/${slug}`;
    assert.equal((await call(org, 'GET', undefined, guest.cookie)).data.dateFormat, 'dd/mm/yyyy', 'default');
    assert.equal((await call(org, 'PATCH', { dateFormat: 'mm/dd/yyyy' }, guest.cookie)).status, 403, 'member cannot change');
    assert.equal((await call(org, 'PATCH', { dateFormat: 'd/m/y' }, owner.cookie)).status, 400);
    assert.equal((await call(org, 'PATCH', { dateFormat: 'yyyy-mm-dd' }, owner.cookie)).status, 200);
    assert.equal((await call(`/api/workspace?workspace=${only.id}`, 'GET', undefined, guest.cookie)).data.dateFormat, 'yyyy-mm-dd');

    // removing someone kills the link they may still hold
    assert.equal((await call(`/api/orgs/${slug}/members/${guest.id}`, 'DELETE', {}, owner.cookie)).status, 200);
    assert.equal((await accept(token, guest)).status, 404);

    const admin = await call(url, 'POST', { role: 'admin' }, owner.cookie);
    const adminToken = new URL(admin.data.link).searchParams.get('join');
    assert.equal((await accept(adminToken, guest)).status, 200);
    assert.equal((await call(url, 'DELETE', undefined, owner.cookie)).status, 200);
    assert.equal((await preview(adminToken, guest2)).status, 404);

    const late = await call(url, 'POST', { role: 'member' }, owner.cookie);
    await pool.query("UPDATE organization_share_links SET expires_at=now()-interval '1 minute' WHERE revoked_at IS NULL");
    assert.equal((await accept(new URL(late.data.link).searchParams.get('join'), guest)).status, 404);
  } finally {
    server?.kill();
    await pool.end();
  }
});
