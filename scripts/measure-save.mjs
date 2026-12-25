// Times loading and saving one large workspace, before and after specs/project-rows (step 3).
// Needs a built server and TEST_DATABASE_URL: node scripts/measure-save.mjs
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { testDatabaseUrl } from '../tests/helpers/test-database.mjs';

const PROJECTS = 300, NOTE = 9000, ROUNDS = 20;
const databaseUrl = testDatabaseUrl();
const pool = new pg.Pool({ connectionString: databaseUrl });
const uploadDir = await mkdtemp(join(tmpdir(), 'memory-measure-'));
const port = 25000 + Math.floor(Math.random() * 10000);
const base = `http://127.0.0.1:${port}`;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
let server, userId;
try {
  await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
  server = spawn(process.execPath, ['dist-server/server/server.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploadDir, PORT: String(port), NODE_ENV: 'development' },
    stdio: 'ignore',
  });
  let ready = false;
  for (let i = 0; i < 60 && !ready; i += 1) {
    try { ready = (await fetch(`${base}/api/health`)).ok; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  if (!ready) throw new Error('Server did not start');
  let cookie;
  const call = async (path, method = 'GET', payload) => {
    const start = performance.now();
    const response = await fetch(base + path, {
      method,
      headers: { ...(cookie && { cookie }), ...(payload && { 'content-type': 'application/json' }) },
      body: payload && JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(data).slice(0, 200)}`);
    return { data, ms: performance.now() - start, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  const signUp = await call('/api/register', 'POST', { name: 'measure', email: `zz-measure-${randomUUID()}@example.test`, password: 'strong-password-123' });
  userId = signUp.data.user.id;
  cookie = signUp.cookie;

  let snap = (await call('/api/workspace')).data;
  const data = snap.data ?? {};
  data.charts ??= [];
  data.projects = Array.from({ length: PROJECTS }, (_, i) => ({
    id: `m${i}`, name: `Dự án ${i}`, status: 'active', samples: [], processes: [], children: [], note: 'x'.repeat(NOTE),
  }));
  const first = await call('/api/workspace', 'PUT', { data, revision: snap.revision, baseHashes: snap.hashes });
  const gets = [], puts = [];
  for (let i = 0; i < ROUNDS; i += 1) {
    const got = await call('/api/workspace');
    gets.push(got.ms);
    snap = got.data;
    snap.data.projects[i].name = `Đổi ${i}`;
    puts.push((await call('/api/workspace', 'PUT', { data: snap.data, revision: snap.revision, baseHashes: snap.hashes })).ms);
  }
  const version = (await pool.query('SHOW server_version')).rows[0].server_version;
  console.log(`PostgreSQL ${version} | ${PROJECTS} projects, ${(JSON.stringify(snap.data).length / 1e6).toFixed(1)} MB | first save ${first.ms.toFixed(0)} ms | load median ${median(gets).toFixed(0)} ms | save one project median ${median(puts).toFixed(0)} ms`);
} finally {
  if (server && server.exitCode === null) { server.kill(); await new Promise((r) => server.once('exit', r)); }
  if (userId) await pool.query('DELETE FROM users WHERE id=$1', [userId]);
  await pool.end();
  await rm(uploadDir, { recursive: true, force: true });
}
