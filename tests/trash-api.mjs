import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';

// specs/trash T-api: GET sends server time, PUT stores a valid trash list and refuses a malformed one. Disposable database only.
test('trash through /api/workspace', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-trash-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  let server, userId;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    server = spawn(process.execPath, ['dist-server/server/server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploadDir, PORT: String(port), NODE_ENV: 'development' }, stdio: 'ignore' });
    let ready = false;
    for (let i = 0; i < 40 && !ready; i += 1) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${server.exitCode}`);
      try { ready = (await fetch(`${base}/api/health`)).ok; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(ready);
    const call = async (path, method = 'GET', payload, cookie) => {
      const headers = cookie ? { cookie } : {};
      if (payload !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(base + path, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
      return { status: response.status, data: await response.json().catch(() => null), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    };
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const reg = await call('/api/register', 'POST', { name: 'trash', email: `zz-trash-${suffix}@example.test`, password: 'strong-password-123' });
    assert.equal(reg.status, 200, JSON.stringify(reg.data));
    userId = reg.data.user.id;
    const cookie = reg.cookie;

    const first = await call('/api/workspace', 'GET', undefined, cookie);
    assert.equal(first.status, 200);
    assert.ok(Math.abs(first.data.serverNow - Date.now()) < 60_000, 'serverNow is the server clock');

    const entry = { id: 'e1', kind: 'sample', label: 'A1', deletedAt: Date.now(), deletedBy: { id: 'u', name: 'An' }, at: { index: 0 }, item: { id: 's1', code: 'A1', steps: [] } };
    const project = trash => ({ id: 'p1', name: 'P', status: 'active', samples: [], processes: [], flows: [], children: [], trash });
    const bad = await call('/api/workspace', 'PUT', { data: { projects: [project([{ ...entry, kind: 'chart' }])], charts: [] }, revision: first.data.revision }, cookie);
    assert.equal(bad.status, 400);
    const ok = await call('/api/workspace', 'PUT', { data: { projects: [project([entry])], charts: [] }, revision: first.data.revision }, cookie);
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    // T13/T16: a sample moved to the trash is recorded as deleted in its history, and back again as created.
    const sample = { id: 's1', code: 'A1', processId: 'pr1', steps: [] };
    const withSample = { ...project([]), samples: [sample] };
    const w2 = (await call('/api/workspace', 'GET', undefined, cookie)).data;
    assert.equal((await call('/api/workspace', 'PUT', { data: { projects: [withSample], charts: [] }, revision: w2.revision }, cookie)).status, 200);
    const w3 = (await call('/api/workspace', 'GET', undefined, cookie)).data;
    const trashed = { ...project([{ ...entry, item: sample }]), samples: [] };
    assert.equal((await call('/api/workspace', 'PUT', { data: { projects: [trashed], charts: [] }, revision: w3.revision }, cookie)).status, 200);
    const hist = (await call('/api/sample-history?sample=s1', 'GET', undefined, cookie)).data.history;
    assert.ok(hist.some(h => h.type === 'deleted'), JSON.stringify(hist.map(h => h.type)));
    const w4 = (await call('/api/workspace', 'GET', undefined, cookie)).data;
    assert.equal((await call('/api/workspace', 'PUT', { data: { projects: [withSample], charts: [] }, revision: w4.revision }, cookie)).status, 200);
    const hist2 = (await call('/api/sample-history?sample=s1', 'GET', undefined, cookie)).data.history;
    assert.ok(hist2.some(h => h.type === 'created'));
    const again = await call('/api/workspace', 'GET', undefined, cookie);
    assert.ok(again.data.data.projects[0].samples.length === 1);
  } finally {
    server?.kill();
    if (userId) await pool.query('DELETE FROM users WHERE id=$1', [userId]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
