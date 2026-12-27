import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';
import { badFields, badValues, fieldPlaces, valuePlaces } from './helpers/bad-step-fields.mjs';
import { fingerprint, prepareRows, putDocument, readDocument } from './helpers/workspace-rows.mjs';

// specs/step-fields: server side of F3, F12, F14, F37 to F40, F43 to F45. Disposable database only.
const proj = (id, extra = {}) => ({ id, name: id, status: 'active', samples: [], processes: [], children: [], ...extra });
test('step fields on the server', async () => {
  const databaseUrl = testDatabaseUrl();
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-sf-'));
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
    for (const label of ['admin', 'alice', 'bob', 'viewer', 'outsider']) people[label] = await person(label);
    const P = people;

    const org = randomUUID(); orgIds.push(org);
    const biz = randomUUID();
    await pool.query("INSERT INTO organizations(id,name) VALUES($1,'zz fields')", [org]);
    await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','zz',$2)", [biz, org]);
    await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'admin')", [org, P.admin.id]);
    for (const who of [P.alice, P.bob, P.viewer]) await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'member')", [org, who.id]);
    for (const [who, role] of [[P.alice, 'editor'], [P.bob, 'editor'], [P.viewer, 'viewer']]) await pool.query('INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,$3)', [biz, who.id, role]);
    // The outsider runs a business of their own.
    const otherOrg = randomUUID(), other = randomUUID(); orgIds.push(otherOrg);
    await pool.query("INSERT INTO organizations(id,name) VALUES($1,'zz other')", [otherOrg]);
    await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','zz other',$2)", [other, otherOrg]);
    await pool.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'admin')", [otherOrg, P.outsider.id]);
    await putDocument(pool, biz, { projects: [], charts: [] });

    const url = `/api/workspace?workspace=${biz}`;
    const snap = async who => { const r = await call(url, 'GET', undefined, who.cookie); assert.equal(r.status, 200); assert.ok(r.data.hashes, 'GET returns hashes'); return { data: structuredClone(r.data.data), revision: r.data.revision, hashes: r.data.hashes }; };
    const put = (who, s, change, withHashes = true) => { change(s.data); return call(url, 'PUT', { data: s.data, revision: s.revision, ...(withHashes ? { baseHashes: s.hashes } : {}) }, who.cookie); };
    const find = (list, id) => { for (const item of list) { if (item.id === id) return item; const hit = find(item.children ?? [], id); if (hit) return hit; } return null; };

    const field = (id, name, unit = '') => ({ id, name, unit });
    const trial = d => find(d.projects, 'pa').samples[0].steps[0];
    const pstep = d => find(d.projects, 'pa').processes[0].steps[0];
    const typed = ['12', '12,5', '12.5', '-3', '0', '<0,5', 'không đo'];

    // F3, F12, F45: what was typed comes back as typed, also without a field and under a JS name
    let a = await snap(P.alice);
    assert.equal((await put(P.alice, a, d => d.projects.push(proj('pa', {
      processes: [{ id: 'pr1', name: 'P', steps: [{ id: 'ps1', name: 'S', fields: [...typed.map((_, i) => field(`f${i}`, `Bí mật ${i}`, 'NTU')), field('constructor', 'Tên JS')] }] }],
      samples: [{ id: 's1', code: 'A1', steps: [{ id: 'st1' }] }],
    })))).status, 200);
    a = await snap(P.alice);
    const values = { ...Object.fromEntries(typed.map((v, i) => [`f${i}`, { v }])), gone: { v: 'mồ côi' }, constructor: { v: '7' } };
    assert.equal((await put(P.alice, a, d => { trial(d).values = values; })).status, 200);
    a = await snap(P.alice);
    assert.deepEqual(trial(a.data).values, values, 'F3 F12 F45');
    assert.equal(pstep(a.data).fields.length, typed.length + 1);

    // F14: the saved history names the field; a rename alone adds no line
    const history = async () => (await call(`/api/sample-history?workspace=${biz}&sample=s1`, 'GET', undefined, P.alice.cookie)).data.history;
    let lines = await history();
    assert.ok(lines[0].changes.some(c => c.field === 'Bước 1 · Trường riêng · Bí mật 1' && c.before === '' && c.after === '12,5 NTU'), 'F14');
    const count = lines.length;
    assert.equal((await put(P.alice, a, d => { pstep(d).fields[1].name = 'Bí mật mới'; pstep(d).fields.reverse(); })).status, 200);
    lines = await history();
    assert.equal(lines.length, count, 'F14: rename and reorder');

    // Every refused save below leaves every row as it was.
    const refused = async (who, change, status, name) => {
      const s = await snap(who), before = await fingerprint(pool, biz);
      const r = await put(who, s, change);
      assert.equal(r.status, status, name);
      assert.deepEqual(await fingerprint(pool, biz), before, `${name}: nothing saved`);
      return r;
    };
    // F37: a viewer, and an editor who does not hold this project
    for (const who of [P.viewer, P.bob]) {
      await refused(who, d => { pstep(d).fields[0].name = 'x'; }, 403, `F37 fields ${who.label}`);
      await refused(who, d => { trial(d).values.f0 = { v: '99' }; }, 403, `F37 values ${who.label}`);
    }

    // F38: someone from another business
    a = await snap(P.alice);
    const untouched = await fingerprint(pool, biz);
    for (const r of [await call(url, 'GET', undefined, P.outsider.cookie), await call(`/api/sample-history?workspace=${biz}&sample=s1`, 'GET', undefined, P.outsider.cookie),
      await put(P.outsider, a, d => { trial(d).values.f0 = { v: '99' }; })]) {
      assert.equal(r.status, 403, 'F38');
      assert.doesNotMatch(JSON.stringify(r.data), /Bí mật|12,5|NTU/, 'F38: no field name or value in the answer');
    }
    assert.deepEqual(await fingerprint(pool, biz), untouched, 'F38: nothing saved');

    // F40: alice types a value, admin hides or deletes the field from an older copy
    for (const change of [d => { pstep(d).fields[0].hidden = true; }, d => { pstep(d).fields.shift(); }]) {
      const old = await snap(P.admin);
      a = await snap(P.alice);
      const text = String(Math.random()).slice(0, 8);
      assert.equal((await put(P.alice, a, d => { trial(d).values.f0 = { v: text }; })).status, 200);
      const before = await fingerprint(pool, biz);
      const r = await put(P.admin, old, change);
      assert.equal(r.status, 409, 'F40');
      assert.deepEqual(r.data.conflicts.map(c => c.id), ['pa']);
      assert.deepEqual(await fingerprint(pool, biz), before, 'F40: nothing saved');
      assert.equal(trial((await readDocument(pool, biz)).data).values.f0.v, text, 'F40: her value is still there');
    }

    // F43, F44, F45: each malformed shape, live and in the Trash
    for (const [places, bad] of [[fieldPlaces, badFields], [valuePlaces, badValues]])
      for (const [place, make] of Object.entries(places)) for (const [name, x] of bad)
        await refused(P.alice, d => Object.assign(find(d.projects, 'pa'), make(x)), 400, `F43 ${place}: ${name}`);

    // F39: access taken away while the dialog is open
    a = await snap(P.alice);
    await pool.query('DELETE FROM workspace_members WHERE workspace_owner_id=$1 AND user_id=$2', [biz, P.alice.id]);
    await pool.query('DELETE FROM project_members WHERE workspace_id=$1 AND user_id=$2', [biz, P.alice.id]);
    await pool.query('DELETE FROM organization_members WHERE organization_id=$1 AND user_id=$2', [org, P.alice.id]);
    const last = await fingerprint(pool, biz);
    assert.equal((await put(P.alice, a, d => { pstep(d).fields[0].name = 'x'; })).status, 403, 'F39');
    assert.deepEqual(await fingerprint(pool, biz), last, 'F39: nothing saved');
  } finally {
    server?.kill();
    await pool.query('DELETE FROM organizations WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM workspace_registry WHERE id=ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
