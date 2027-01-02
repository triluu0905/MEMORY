import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import test from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';

test('HTTP API persists and isolates user data', async () => {
  const databaseUrl = testDatabaseUrl();
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-integration-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const users = [];
  let server;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    server = spawn(process.execPath, ['dist-server/server/server.js'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploadDir, PORT: String(port), NODE_ENV: 'development' },
      stdio: 'ignore'
    });
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${server.exitCode}`);
      try { ready = (await fetch(`${base}/api/health`)).ok; }
      catch { /* Wait for the server to bind. */ }
      if (ready) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'health endpoint should become ready');

    async function call(path, method = 'GET', payload, cookie, extra = {}) {
      const headers = { ...extra };
      if (cookie) headers.cookie = cookie;
      let body = payload;
      if (payload !== undefined && !(payload instanceof Uint8Array)) {
        headers['content-type'] = 'application/json';
        body = JSON.stringify(payload);
      }
      const response = await fetch(base + path, { method, headers, body });
      return {
        status: response.status,
        data: response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text(),
        cookie: response.headers.get('set-cookie')?.split(';')[0]
      };
    }

    assert.equal((await call('/login.html')).status, 200);
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const emailA = `a-${suffix}@example.test`, emailB = `b-${suffix}@example.test`;
    // N23: browsers get the error page for a missing path, API callers keep JSON.
    const missing = await fetch(`${base}/missing/page.html`);
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get('content-type'), /text\/html/);
    assert.match(await missing.text(), /<meta name="status" content="404">/);
    const missingApi = await fetch(`${base}/api/missing`);
    assert.notEqual(missingApi.status, 200);
    assert.match(missingApi.headers.get('content-type'), /application\/json/);
    const a = await call('/api/register', 'POST', { name: 'Test A', email: emailA, password: 'strong-password-123' });
    assert.equal(a.status, 200);
    users.push(a.data.user.id);
    await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [a.data.user.id]); // D-33
    assert.ok(a.cookie?.startsWith('memory_session='));
    assert.equal((await call('/api/register', 'POST', { name: 'Test A', email: emailA, password: 'strong-password-123' })).status, 409);
    const b = await call('/api/register', 'POST', { name: 'Test B', email: emailB, password: 'strong-password-456' });
    assert.equal(b.status, 200);
    users.push(b.data.user.id);
    await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [b.data.user.id]); // D-33
    // Username login: optional at signup, unique ignoring case, usable instead of email.
    const uname = `user.${Date.now().toString(36)}`;
    const c = await call('/api/register', 'POST', { name: 'Test C', email: `c-${uname}@example.test`, username: uname, password: 'strong-password-789' });
    assert.equal(c.status, 200);
    assert.equal(c.data.user.name, uname, 'display name follows the username');
    users.push(c.data.user.id);
    await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [c.data.user.id]); // D-33
    assert.equal((await call('/api/register', 'POST', { name: 'Test D', email: `d-${uname}@example.test`, username: uname.toUpperCase(), password: 'strong-password-789' })).status, 409);
    assert.equal((await call('/api/register', 'POST', { name: 'Test D', email: `d-${uname}@example.test`, username: 'a b', password: 'strong-password-789' })).status, 400);
    assert.equal((await call('/api/login', 'POST', { identifier: uname.toUpperCase(), password: 'strong-password-789' })).status, 200);
    assert.equal((await call('/api/login', 'POST', { identifier: uname, password: 'wrong-password-000' })).status, 401);
    assert.equal((await call('/api/login', 'POST', { identifier: `c-${uname}@example.test`, password: 'strong-password-789' })).status, 200);
    // Existing accounts can set a username from their profile; it must stay unique.
    const bCookie = (await call('/api/login', 'POST', { email: emailB, password: 'strong-password-456' })).cookie;
    assert.equal((await call('/api/me', 'PATCH', { name: 'Test B', username: uname.toUpperCase() }, bCookie)).status, 409);
    const bName = `b.${uname}`;
    const setB = await call('/api/me', 'PATCH', { name: 'Test B', username: bName.toUpperCase() }, bCookie);
    assert.equal(setB.status, 200);
    assert.equal(setB.data.user.username, bName);
    assert.equal((await call('/api/login', 'POST', { identifier: bName, password: 'strong-password-456' })).status, 200);
    assert.equal((await call('/api/me', 'PATCH', { name: 'Test B' }, bCookie)).data.user.username, bName);
    assert.equal((await call('/api/me', 'GET', undefined, a.cookie)).data.user.email, emailA);
    assert.equal((await call('/api/workspace', 'GET', undefined, b.cookie)).data.data, null);
    assert.equal((await call('/api/sample-history?sample=s1&workspace=' + a.data.user.id, 'GET', undefined, b.cookie)).status, 403);

    const first = { projects: [{ id: 'p1', name: 'Project', children: [], samples: [] }], charts: [] };
    const second = { projects: [{ ...first.projects[0], name: 'Renamed' }], charts: [] };
    assert.equal((await call('/api/workspace', 'PUT', { data: first, revision: '0' }, a.cookie)).data.revision, '1');
    assert.equal((await call('/api/workspace', 'PUT', { data: second, revision: '1' }, a.cookie)).data.revision, '2');
    assert.equal((await call('/api/workspace', 'PUT', { data: first, revision: '1' }, a.cookie)).status, 409);
    // N30, N31: markup in an identifier is refused and nothing is stored.
    const evil = { projects: [{ id: 'x" onmouseover="alert(1)', name: 'p', samples: [] }], charts: [] };
    assert.equal((await call('/api/workspace', 'PUT', { data: evil, revision: '2' }, a.cookie)).status, 400);
    assert.equal((await call('/api/workspace', 'PUT', { data: { projects: [], charts: [{ id: 'c1', images: [{ src: 'javascript:alert(1)' }] }] }, revision: '2' }, a.cookie)).status, 400);
    assert.equal((await call('/api/workspace', 'GET', undefined, a.cookie)).data.revision, '2');
    // F1, F3, F13, F20: a sample may carry a flowchart; bad flowcharts are refused and nothing is stored.
    const flowNodes = [{ id: 'n1', type: 'step', x: 0, y: 0, title: 'Nghiền', params: 'pH 7', equip: 'Máy xay' }, { id: 'n2', type: 'product', x: 0, y: 120, title: 'Oleosome' }];
    const withFlow = { projects: [{ ...first.projects[0], samples: [{ id: 'fl1', code: 'M1', steps: [], flow: { v: 1, nodes: flowNodes, edges: [{ id: 'e1', fromId: 'n1', toId: 'n2', label: '' }] } }] }], charts: [] };
    assert.equal((await call('/api/workspace', 'PUT', { data: withFlow, revision: '2' }, a.cookie)).data.revision, '3');
    assert.deepEqual((await call('/api/workspace', 'GET', undefined, a.cookie)).data.data.projects[0].samples[0].flow, withFlow.projects[0].samples[0].flow);
    const badFlow = flow => ({ projects: [{ ...first.projects[0], samples: [{ id: 'fl1', code: 'M1', steps: [], flow }] }], charts: [] });
    for (const flow of [{ v: 1, nodes: [{ id: 'n1', type: 'step', x: 0, y: 0 }], edges: [{ id: 'e1', fromId: 'n1', toId: 'ghost', label: '' }] }, { v: 1, nodes: [{ id: 'n"1', type: 'step', x: 0, y: 0 }], edges: [] }, { v: 1, nodes: Array.from({ length: 61 }, (_, i) => ({ id: `n${i}`, type: 'step', x: 0, y: 0 })), edges: [] }, 'oops']) {
      assert.equal((await call('/api/workspace', 'PUT', { data: badFlow(flow), revision: '3' }, a.cookie)).status, 400);
    }
    assert.equal((await call('/api/workspace', 'GET', undefined, a.cookie)).data.revision, '3');
    const sampleHistory = await call('/api/sample-history?sample=fl1', 'GET', undefined, a.cookie);
    assert.equal(sampleHistory.status, 200);
    // Deleting the sample removes its flowchart with it.
    assert.equal((await call('/api/workspace', 'PUT', { data: second, revision: '3' }, a.cookie)).data.revision, '4');
    assert.equal(JSON.stringify((await call('/api/workspace', 'GET', undefined, a.cookie)).data.data).includes('"flow"'), false);
    // N32: every page carries a CSP without unsafe-inline scripts, and framing is denied.
    for (const page of ['/login.html', '/app.html', '/api/health']) {
      const r = await fetch(base + page);
      const csp = r.headers.get('content-security-policy') || '';
      assert.match(csp, /script-src 'self'(;|$)/, page);
      assert.match(csp, /frame-ancestors 'none'/, page);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff', page);
    }
    // Old .html addresses (saved links, links in sent mail) move to the clean one and keep the query.
    const old = await fetch(`${base}/verify-email.html?token=a`, { redirect: 'manual' });
    assert.equal(old.status, 301);
    assert.equal(old.headers.get('location'), '/verify-email?token=a');
    for (const page of ['/', '/login', '/signup', '/app', '/privacy', '/error']) assert.equal((await fetch(base + page)).status, 200, page);
    const loginHtml = await (await fetch(`${base}/login.html`)).text();
    assert.doesNotMatch(loginHtml, /<script>/);
    assert.equal((await call('/api/workspace', 'GET', undefined, a.cookie)).data.data.projects[0].name, 'Renamed');
    assert.equal((await call('/api/workspace', 'GET', undefined, b.cookie)).data.data, null);

    const workspaceId = a.data.user.id;
    const invitation = await call(`/api/workspaces/${workspaceId}/invitations`, 'POST', { email: emailB, role: 'editor' }, a.cookie);
    assert.equal(invitation.status, 201);
    assert.equal((await call(`/api/workspaces/${workspaceId}/invitations`, 'POST', { email: emailB, role: 'viewer' }, b.cookie)).status, 403);
    assert.equal((await call('/api/invitations/accept', 'POST', { token: invitation.data.token }, a.cookie)).status, 403);
    assert.equal((await call('/api/invitations/accept', 'POST', { token: invitation.data.token }, b.cookie)).status, 200);
    assert.equal((await call('/api/invitations/accept', 'POST', { token: invitation.data.token }, b.cookie)).status, 404);
    const shared = await call(`/api/workspace?workspace=${workspaceId}`, 'GET', undefined, b.cookie);
    assert.equal(shared.status, 200);
    assert.equal(shared.data.data.projects[0].name, 'Renamed');
    // D-27: an invited editor changes a project only after its owner grants it (grant endpoint comes in step 4, so insert the row).
    assert.equal((await call(`/api/workspace?workspace=${workspaceId}`, 'PUT', { data: { projects: [{ ...second.projects[0], name: 'Hijack' }], charts: [] }, revision: shared.data.revision }, b.cookie)).status, 403, 'editor without a grant');
    await pool.query("INSERT INTO project_members(workspace_id,project_id,user_id,role,granted_by) VALUES($1,'p1',$2,'editor',$3)", [workspaceId, b.data.user.id, a.data.user.id]);
    assert.equal((await call(`/api/workspace?workspace=${workspaceId}`, 'PUT', { data: second, revision: shared.data.revision }, b.cookie)).status, 200);
    const members = await call(`/api/workspaces/${workspaceId}/members`, 'GET', undefined, a.cookie);
    assert.equal(members.data.members.length, 2);
    // Step owners are picked from this list: any member reads it, only the workspace owner may assign.
    const peopleA = await call(`/api/workspace-people?workspace=${workspaceId}`, 'GET', undefined, a.cookie);
    assert.equal(peopleA.status, 200);
    assert.equal(peopleA.data.canAssign, true);
    assert.equal(peopleA.data.people.length, 2);
    assert.ok(peopleA.data.people.every(person => Object.keys(person).sort().join() === 'id,name,viewOnly'), 'people list must not expose emails');
    const peopleB = await call(`/api/workspace-people?workspace=${workspaceId}`, 'GET', undefined, b.cookie);
    assert.equal(peopleB.status, 200);
    assert.equal(peopleB.data.canAssign, false);
    assert.equal((await call('/api/workspace-people?workspace=00000000-0000-4000-8000-000000000000', 'GET', undefined, b.cookie)).status, 403);
    const activities = await call(`/api/workspaces/${workspaceId}/activities`, 'GET', undefined, a.cookie);
    assert.equal(activities.data.activities[0].type, 'member_joined');

    const sample = { id: 's1', code: 'B1', processId: 'pr1', steps: [{ id: 'st1', date: '2026-11-24', procText: 'Mix', chems: [], cond: {}, res: {}, images: [], note: '' }] };
    const processes = [{ id: 'pr1', name: 'Quy trình chung', steps: [{ id: 'ps1', title: 'Trộn', ownerId: peopleA.data.people[0].id }] }];
    const withSample = { projects: [{ ...second.projects[0], processes, samples: [sample] }], charts: [] };
    const current = await call(`/api/workspace?workspace=${workspaceId}`, 'GET', undefined, a.cookie);
    assert.equal((await call(`/api/workspace?workspace=${workspaceId}`, 'PUT', { data: withSample, revision: current.data.revision }, a.cookie)).status, 200);
    const edited = { projects: [{ ...second.projects[0], processes, samples: [{ ...sample, steps: [{ ...sample.steps[0], procText: 'Mix and heat' }] }] }], charts: [] };
    const afterCreate = await call(`/api/workspace?workspace=${workspaceId}`, 'GET', undefined, b.cookie);
    assert.equal((await call(`/api/workspace?workspace=${workspaceId}`, 'PUT', { data: edited, revision: afterCreate.data.revision }, b.cookie)).status, 200);
    // FR-PC-07: an editor cannot assign or change step owners, the server refuses it.
    const freshB = await call(`/api/workspace?workspace=${workspaceId}`, 'GET', undefined, b.cookie);
    const stepsWith = steps => ({ projects: [{ ...second.projects[0], processes: [{ ...processes[0], steps }], samples: edited.projects[0].samples }], charts: [] });
    const putB = data => call(`/api/workspace?workspace=${workspaceId}`, 'PUT', { data, revision: freshB.data.revision }, b.cookie);
    assert.equal((await putB(stepsWith([{ ...processes[0].steps[0], ownerId: peopleA.data.people[1].id }]))).status, 403, 'editor reassigns');
    assert.equal((await putB(stepsWith([{ ...processes[0].steps[0], ownerId: null }]))).status, 403, 'editor clears owner');
    assert.equal((await putB(stepsWith([processes[0].steps[0], { id: 'ps2', title: 'Mới', ownerId: peopleA.data.people[0].id }]))).status, 403, 'editor adds owned step');
    assert.equal((await putB(stepsWith([processes[0].steps[0], { id: 'ps3', title: 'Mới', ownerId: null }]))).status, 200, 'editor adds unassigned step');
    assert.equal((await call(`/api/workspace?workspace=${workspaceId}`, 'PUT', { data: withSample, revision: afterCreate.data.revision }, a.cookie)).status, 409);
    const history = await call(`/api/sample-history?sample=s1&workspace=${workspaceId}`, 'GET', undefined, a.cookie);
    assert.equal(history.status, 200);
    assert.equal(history.data.history.length, 2);
    assert.equal(history.data.history[0].actor_name, 'Test B');
    assert.deepEqual(history.data.history[0].changes.find(change => change.field === 'Bước 1 · Quy trình'),
      { field: 'Bước 1 · Quy trình', before: 'Mix', after: 'Mix and heat' });
    assert.equal(history.data.history[1].type, 'created');
    assert.equal(history.data.history[1].actor_name, 'Test A');

    const file = new TextEncoder().encode('file-check');
    const uploaded = await call('/api/files', 'POST', file, a.cookie, { 'content-type': 'text/plain', 'x-file-name': 'check.txt' });
    assert.equal(uploaded.status, 201);
    const filePath = `/api/files/${uploaded.data.id}`;
    assert.equal((await call(filePath, 'GET', undefined, a.cookie)).data, 'file-check');
    assert.equal((await call(filePath, 'GET', undefined, b.cookie)).status, 404);
    assert.equal((await call(filePath, 'DELETE', undefined, b.cookie)).status, 404);
    assert.equal((await call(filePath, 'DELETE', undefined, a.cookie)).status, 200);
    assert.equal((await call(filePath, 'GET', undefined, a.cookie)).status, 404);
    assert.equal((await call('/api/login', 'POST', { email: emailA, password: 'strong-password-123' }, undefined, { origin: 'https://other.example' })).status, 403);
    assert.equal((await call('/api/logout', 'POST', undefined, a.cookie)).status, 200);
    assert.equal((await call('/api/me', 'GET', undefined, a.cookie)).status, 401);
    const phone = await call('/api/login', 'POST', { email: emailA, password: 'strong-password-123' });
    const laptop = await call('/api/login', 'POST', { email: emailA, password: 'strong-password-123' });
    assert.equal((await call('/api/me', 'GET', undefined, phone.cookie)).status, 200);
    assert.equal((await call('/api/logout-all', 'POST', undefined, laptop.cookie)).status, 200);
    assert.equal((await call('/api/me', 'GET', undefined, phone.cookie)).status, 401);
    assert.equal((await call('/api/me', 'GET', undefined, laptop.cookie)).status, 401);
    assert.equal((await call('/api/logout-all', 'POST')).status, 401);
    assert.equal((await call('/api/forgot-password', 'POST', { email: emailA })).status, 202);
    assert.equal((await call('/api/forgot-password', 'POST', { email: `missing-${suffix}@example.test` })).status, 202);
    assert.equal((await pool.query('SELECT count(*)::integer AS count FROM password_reset_tokens WHERE user_id=$1', [a.data.user.id])).rows[0].count, 1);
    const resetToken = `known-reset-token-${suffix}`;
    await pool.query('DELETE FROM password_reset_tokens WHERE user_id=$1', [a.data.user.id]);
    await pool.query("INSERT INTO password_reset_tokens(token_hash,user_id,expires_at) VALUES($1,$2,now() + interval '1 hour')", [createHash('sha256').update(resetToken).digest('hex'), a.data.user.id]);
    assert.equal((await call('/api/reset-password', 'POST', { token: resetToken, password: 'changed-password-456' })).status, 200);
    assert.equal((await call('/api/login', 'POST', { email: emailA, password: 'strong-password-123' })).status, 401);
    assert.equal((await call('/api/login', 'POST', { email: emailA, password: 'changed-password-456' })).status, 200);
    assert.equal((await call('/api/reset-password', 'POST', { token: resetToken, password: 'another-password-789' })).status, 400);
    // Routes moved out of server.ts: profile language and personal member removal.
    const again = await call('/api/login', 'POST', { email: emailA, password: 'changed-password-456' });
    const owner = again.cookie;
    const profile = await call('/api/me', 'PATCH', { name: 'Test A', language: 'en' }, owner);
    assert.equal(profile.status, 200);
    assert.equal(profile.data.user.language, 'en');
    assert.equal((await call('/api/me', 'PATCH', { name: 'Test A', language: 'xx' }, owner)).status, 400);
    const ownWorkspace = again.data.user.id;
    assert.equal((await call(`/api/workspaces/${ownWorkspace}/members/${ownWorkspace}`, 'DELETE', undefined, owner)).status, 400);
    assert.equal((await call(`/api/workspaces/${ownWorkspace}/members/${b.data.user.id}`, 'DELETE', undefined, b.cookie)).status, 403);
    assert.equal((await call(`/api/workspaces/${ownWorkspace}/members/${b.data.user.id}`, 'DELETE', undefined, owner)).status, 200);
    assert.equal((await call(`/api/workspaces/${ownWorkspace}/members/${b.data.user.id}`, 'DELETE', undefined, owner)).status, 404);
    assert.equal((await call(`/api/workspace?workspace=${ownWorkspace}`, 'GET', undefined, b.cookie)).status, 403);
  } finally {
    if (server && server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM');
      await new Promise(resolve => server.once('exit', resolve));
    }
    if (users.length) await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
