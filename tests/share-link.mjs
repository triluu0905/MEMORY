import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';

// D-54: one shared invite link per workspace. Disposable database only.
test('shared invite link flow', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const port = 25000 + Math.floor(Math.random() * 10000), base = `http://127.0.0.1:${port}`;
  let server;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    server = spawn(process.execPath, ['dist-server/server/server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: await mkdtemp(join(tmpdir(), 'memory-sl-')), PORT: String(port), NODE_ENV: 'development' }, stdio: 'ignore' });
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
    const url = `/api/workspaces/${owner.id}/share-link`;

    assert.equal((await call(url, 'POST', { role: 'editor' }, guest.cookie)).status, 403, 'owner only');
    assert.equal((await call(url, 'POST', { role: 'admin' }, owner.cookie)).status, 400);
    const first = await call(url, 'POST', { role: 'viewer' }, owner.cookie);
    assert.equal(first.status, 201);
    assert.ok(first.data.token);
    assert.equal((await call(url, 'GET', undefined, owner.cookie)).data.link.role, 'viewer');
    assert.equal('token' in (await call(url, 'GET', undefined, owner.cookie)).data.link, false, 'token is never read back');

    const peek = await call('/api/invitations/preview', 'POST', { token: first.data.token }, guest.cookie);
    assert.equal(peek.status, 200); assert.equal(peek.data.emailMatches, true); assert.equal(peek.data.role, 'viewer');
    const joined = await call('/api/invitations/accept', 'POST', { token: first.data.token }, guest.cookie);
    assert.equal(joined.status, 200); assert.equal(joined.data.workspaceId, owner.id); assert.equal(joined.data.role, 'viewer');
    // multi-use: a second person joins with the same link
    assert.equal((await call('/api/invitations/accept', 'POST', { token: first.data.token }, guest2.cookie)).status, 200);
    // repeat accept does not duplicate the join event
    await call('/api/invitations/accept', 'POST', { token: first.data.token }, guest.cookie);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM workspace_activities WHERE workspace_owner_id=$1 AND actor_id=$2 AND type='member_joined'", [owner.id, guest.id])).rows[0].n, 1);
    // the owner opening their own link keeps the owner role
    assert.equal((await call('/api/invitations/accept', 'POST', { token: first.data.token }, owner.cookie)).data.role, 'owner');
    assert.equal((await pool.query("SELECT role FROM workspace_members WHERE workspace_owner_id=$1 AND user_id=$2", [owner.id, owner.id])).rows[0].role, 'owner');

    // new link kills the old one
    const second = await call(url, 'POST', { role: 'editor' }, owner.cookie);
    assert.equal((await call('/api/invitations/preview', 'POST', { token: first.data.token }, guest.cookie)).status, 404);
    assert.equal((await call('/api/invitations/preview', 'POST', { token: second.data.token }, guest.cookie)).data.role, 'editor');
    // revoke
    assert.equal((await call(url, 'DELETE', undefined, guest.cookie)).status, 403);
    assert.equal((await call(url, 'DELETE', undefined, owner.cookie)).status, 200);
    assert.equal((await call('/api/invitations/accept', 'POST', { token: second.data.token }, guest.cookie)).status, 404);
    assert.equal((await call(url, 'GET', undefined, owner.cookie)).data.link, null);
    // expired
    const third = await call(url, 'POST', { role: 'viewer' }, owner.cookie);
    await pool.query("UPDATE workspace_share_links SET expires_at=now()-interval '1 minute' WHERE revoked_at IS NULL");
    assert.equal((await call('/api/invitations/accept', 'POST', { token: third.data.token }, guest.cookie)).status, 404);
  } finally {
    server?.kill();
    await pool.end();
  }
});
