import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';

// specs/chemical-master/ACCEPTANCE.md C1 to C13. Runs the built server against TEST_DATABASE_URL (never the real database).
test('chemical master data: schema, access between labs, suspended lab, duplicates, limits', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-chem-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const schema = await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8');
  const userIds = [], orgIds = [], sharedIds = [];
  let server;
  try {
    // C1: apply twice, existing tables keep their rows.
    await pool.query(schema);
    const counts = async () => (await Promise.all(['users', 'workspaces', 'organizations', 'organization_members', 'workspace_registry'].map(async t => [t, (await pool.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n])));
    const before = await counts();
    await pool.query(schema);
    assert.deepEqual(await counts(), before, 'C1 second schema run changed existing rows');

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
      await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [response.data.user.id]);
      return { id: response.data.user.id, cookie: response.cookie };
    }
    async function lab(status = 'active') {
      const id = randomUUID(), slug = `c${randomUUID().slice(0, 8)}`;
      orgIds.push(id);
      await pool.query('INSERT INTO organizations(id,name,status) VALUES($1,$2,$3)', [id, `Lab ${slug}`, status]);
      await pool.query("INSERT INTO organization_slugs(slug,organization_id,kind) VALUES($1,$2,'current')", [slug, id]);
      const workspaceId = randomUUID();
      await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','Lab space',$2)", [workspaceId, id]);
      return { id, slug, workspaceId };
    }
    const join_ = (org, user, role) => pool.query('INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,$3)', [org.id, user.id, role]);
    const shared = async (formula, name, hidden = false) => {
      const id = randomUUID(); sharedIds.push(id);
      await pool.query('INSERT INTO chemicals(id,formula,name_en,hidden) VALUES($1,$2,$3,$4)', [id, formula, name, hidden]);
      return id;
    };
    const tag = Math.random().toString(36).slice(2, 8);
    const names = list => list.map(c => c.name_en);

    const admin = await person('admin'), member = await person('member'), outsider = await person('outsider');
    const sysadmin = await person('sysadmin'), otherAdmin = await person('other'), frozenAdmin = await person('frozen');
    await pool.query('UPDATE users SET is_system_admin=true WHERE id=$1', [sysadmin.id]);
    const labA = await lab(), labB = await lab(), frozen = await lab('suspended');
    await join_(labA, admin, 'admin'); await join_(labA, member, 'member');
    await join_(labB, otherAdmin, 'admin'); await join_(frozen, frozenAdmin, 'admin');
    await pool.query("INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,'editor')", [labA.workspaceId, member.id]);
    const sharedAcid = await shared('H2SO4', `Sulfuric acid ${tag}`);
    await shared('HIDDEN', `Hidden shared ${tag}`, true);

    const add = (who, org, body) => call(`/api/orgs/${org.slug}/chemicals`, 'POST', body, who.cookie);
    const picker = (who, org) => call(`/api/chemicals${org ? `?workspace=${org.workspaceId}` : ''}`, 'GET', undefined, who.cookie);

    // C26-style add by admin, and the activity row (C12).
    const made = await add(admin, labA, { formula: 'NaOH', name_en: `Sodium hydroxide ${tag}`, cas: '1310-73-2', synonyms: ['Caustic soda'] });
    assert.equal(made.status, 201); assert.equal(made.data.chemical.scope, 'lab');
    const labAId = made.data.chemical.id;
    const madeB = await add(otherAdmin, labB, { formula: 'KOH', name_en: `Potassium hydroxide ${tag}` });
    assert.equal(madeB.status, 201);
    const labBId = madeB.data.chemical.id;

    // C2: lab workspace sees shared (not hidden) plus its own lab, never the other lab.
    for (const who of [admin, member]) {
      const r = await picker(who, labA);
      assert.equal(r.status, 200);
      assert.ok(names(r.data.chemicals).includes(`Sulfuric acid ${tag}`), 'C2 shared row missing');
      assert.ok(names(r.data.chemicals).includes(`Sodium hydroxide ${tag}`), 'C2 own lab row missing');
      assert.ok(!names(r.data.chemicals).includes(`Potassium hydroxide ${tag}`), 'C2 other lab row leaked');
      assert.ok(!names(r.data.chemicals).includes(`Hidden shared ${tag}`), 'C4 hidden shared row shown');
    }
    // C3: personal workspace gets shared only.
    const personal = await picker(admin, null);
    assert.equal(personal.status, 200);
    assert.ok(names(personal.data.chemicals).includes(`Sulfuric acid ${tag}`));
    assert.ok(!names(personal.data.chemicals).includes(`Sodium hydroxide ${tag}`), 'C3 lab row in personal workspace');
    // C5: no access to the workspace.
    assert.equal((await picker(outsider, labA)).status, 403);
    assert.equal((await picker(otherAdmin, labA)).status, 403);

    // C6, C10: a non-member (other lab admin, system admin) cannot read or write the lab list.
    for (const who of [otherAdmin, sysadmin, outsider]) {
      assert.equal((await call(`/api/orgs/${labA.slug}/chemicals`, 'GET', undefined, who.cookie)).status, 404, 'C6/C10 read');
      assert.equal((await add(who, labA, { formula: 'X', name_en: 'X' })).status, 404, 'C6/C10 write');
    }
    // C7: admin of lab B cannot patch a row of lab A, even through their own slug.
    assert.equal((await call(`/api/orgs/${labB.slug}/chemicals/${labAId}`, 'PATCH', { name_en: 'Hijack' }, otherAdmin.cookie)).status, 404);
    assert.equal((await call(`/api/orgs/${labA.slug}/chemicals/${labBId}`, 'PATCH', { name_en: 'Hijack' }, admin.cookie)).status, 404);
    // C8: shared rows have no write route.
    assert.equal((await call(`/api/orgs/${labA.slug}/chemicals/${sharedAcid}`, 'PATCH', { name_en: 'Hijack' }, admin.cookie)).status, 404);
    assert.equal((await call(`/api/orgs/${labA.slug}/chemicals/not-a-uuid`, 'PATCH', { name_en: 'x' }, admin.cookie)).status, 404);
    assert.equal((await pool.query('SELECT name_en FROM chemicals WHERE id=$1', [sharedAcid])).rows[0].name_en, `Sulfuric acid ${tag}`);
    // C9: a plain member reads but cannot write.
    const memberList = await call(`/api/orgs/${labA.slug}/chemicals`, 'GET', undefined, member.cookie);
    assert.equal(memberList.status, 200); assert.equal(memberList.data.chemicals.length, 1);
    assert.equal((await add(member, labA, { formula: 'X', name_en: 'X' })).status, 403);
    assert.equal((await call(`/api/orgs/${labA.slug}/chemicals/${labAId}`, 'PATCH', { hidden: true }, member.cookie)).status, 403);

    // C12: duplicates are refused per lab, case-insensitive; the same pair is allowed in another lab.
    assert.equal((await add(admin, labA, { formula: 'naoh', name_en: `SODIUM HYDROXIDE ${tag}` })).status, 409);
    assert.equal((await add(otherAdmin, labB, { formula: 'NaOH', name_en: `Sodium hydroxide ${tag}` })).status, 201);
    // Edit, then hide (C4, C28/C29 server side).
    const edited = await call(`/api/orgs/${labA.slug}/chemicals/${labAId}`, 'PATCH', { cas: '', synonyms: ['Lye'] }, admin.cookie);
    assert.equal(edited.status, 200); assert.equal(edited.data.chemical.cas, null); assert.deepEqual(edited.data.chemical.synonyms, ['Lye']);
    assert.equal(edited.data.chemical.name_en, `Sodium hydroxide ${tag}`, 'untouched fields must stay');
    const hid = await call(`/api/orgs/${labA.slug}/chemicals/${labAId}`, 'PATCH', { hidden: true }, admin.cookie);
    assert.equal(hid.status, 200); assert.equal(hid.data.chemical.hidden, true);
    assert.ok(!names((await picker(member, labA)).data.chemicals).includes(`Sodium hydroxide ${tag}`), 'C4 hidden lab row shown in picker');
    assert.ok((await call(`/api/orgs/${labA.slug}/chemicals`, 'GET', undefined, admin.cookie)).data.chemicals.some(c => c.id === labAId && c.hidden), 'admin must still see hidden rows');
    assert.equal((await call(`/api/orgs/${labA.slug}/chemicals`, 'GET', undefined, member.cookie)).data.chemicals.length, 0, 'member must not see hidden rows');
    // Un-hiding into a clash with a visible row is a duplicate.
    assert.equal((await add(admin, labA, { formula: 'NaOH', name_en: `Sodium hydroxide ${tag}` })).status, 201);
    assert.equal((await call(`/api/orgs/${labA.slug}/chemicals/${labAId}`, 'PATCH', { hidden: false }, admin.cookie)).status, 409);
    // C12: one activity row per add, update and hide; the detail holds an id, not the content.
    const activity = await pool.query("SELECT type, detail FROM organization_activities WHERE organization_id=$1 AND type LIKE 'chemical_%' ORDER BY created_at", [labA.id]);
    assert.deepEqual(activity.rows.map(r => r.type), ['chemical_added', 'chemical_updated', 'chemical_hidden', 'chemical_added']);
    assert.deepEqual(Object.keys(activity.rows[0].detail), ['chemical_id']);

    // C11: a suspended lab can be read but not written.
    const frozenRow = randomUUID();
    await pool.query('INSERT INTO chemicals(id,organization_id,formula,name_en) VALUES($1,$2,$3,$4)', [frozenRow, frozen.id, 'HCl', `Hydrochloric acid ${tag}`]);
    assert.equal((await call(`/api/orgs/${frozen.slug}/chemicals`, 'GET', undefined, frozenAdmin.cookie)).status, 200);
    const refused = await add(frozenAdmin, frozen, { formula: 'X', name_en: 'X' });
    assert.equal(refused.status, 403); assert.equal(refused.data.code, 'suspended');
    assert.equal((await call(`/api/orgs/${frozen.slug}/chemicals/${frozenRow}`, 'PATCH', { hidden: true }, frozenAdmin.cookie)).status, 403);

    // C13: bad input is 400; the per-lab limit holds.
    for (const body of [{ formula: '', name_en: 'X' }, { formula: 'X', name_en: '' }, { formula: 'X', name_en: 'x'.repeat(161) }, { formula: 'X', name_en: 'X', cas: '123' }, { formula: 'X', name_en: 'X', synonyms: Array.from({ length: 21 }, (_, i) => `s${i}`) }]) {
      assert.equal((await add(admin, labA, body)).status, 400, JSON.stringify(body).slice(0, 60));
    }
    assert.equal((await call(`/api/orgs/${labA.slug}/chemicals/${labAId}`, 'PATCH', {}, admin.cookie)).status, 400);
    await pool.query("INSERT INTO chemicals(id,organization_id,formula,name_en) SELECT gen_random_uuid(),$1,'F'||g,'Filler '||g FROM generate_series(1,1998) g", [labB.id]);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM chemicals WHERE organization_id=$1', [labB.id])).rows[0].n, 2000);
    const full = await add(otherAdmin, labB, { formula: 'Over', name_en: 'Over the limit' });
    assert.equal(full.status, 409); assert.equal(full.data.code, 'limit');
  } finally {
    server?.kill();
    await pool.query('DELETE FROM chemicals WHERE id = ANY($1::uuid[])', [sharedIds]).catch(() => {});
    await pool.query('DELETE FROM organizations WHERE id = ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM workspace_registry WHERE organization_id = ANY($1::uuid[])', [orgIds]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
