import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';

// specs/lab-catalog/ACCEPTANCE.md groups A and B. Runs the built server against TEST_DATABASE_URL (never the real database).
test('lab catalog: schema, access between labs, suspended lab, duplicates, limits', async () => {
  const databaseUrl = testDatabaseUrl();
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-catalog-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const schema = await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8');
  const userIds = [],
    orgIds = [];
  let server;
  try {
    await pool.query(schema);

    server = spawn(process.execPath, ['dist-server/server/server.js'], {
      cwd: new URL('..', import.meta.url),
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        UPLOAD_DIR: uploadDir,
        PORT: String(port),
        NODE_ENV: 'development',
      },
      stdio: 'ignore',
    });
    let ready = false;
    for (let attempt = 0; attempt < 40 && !ready; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${server.exitCode}`);
      try {
        ready = (await fetch(`${base}/api/health`)).ok;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert.ok(ready);

    async function call(path, method = 'GET', payload, cookie, extra = {}) {
      const headers = { ...extra };
      if (cookie) headers.cookie = cookie;
      if (payload !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(base + path, {
        method,
        headers,
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      return {
        status: response.status,
        data: await response.json().catch(() => null),
        cookie: response.headers.get('set-cookie')?.split(';')[0],
      };
    }
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    async function person(label) {
      const response = await call('/api/register', 'POST', {
        name: label,
        email: `${label}-${suffix}@example.test`,
        password: 'strong-password-123',
      });
      assert.equal(response.status, 200);
      userIds.push(response.data.user.id);
      await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [
        response.data.user.id,
      ]);
      return { id: response.data.user.id, cookie: response.cookie };
    }
    async function lab(status = 'active') {
      const id = randomUUID(),
        slug = `c${randomUUID().slice(0, 8)}`;
      orgIds.push(id);
      await pool.query('INSERT INTO organizations(id,name,status) VALUES($1,$2,$3)', [
        id,
        `Lab ${slug}`,
        status,
      ]);
      await pool.query(
        "INSERT INTO organization_slugs(slug,organization_id,kind) VALUES($1,$2,'current')",
        [slug, id],
      );
      const workspaceId = randomUUID();
      await pool.query(
        "INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','Lab space',$2)",
        [workspaceId, id],
      );
      return { id, slug, workspaceId };
    }
    const join_ = (org, user, role) =>
      pool.query(
        'INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,$3)',
        [org.id, user.id, role],
      );
    const spaceMember = (org, user) =>
      pool.query(
        "INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,'editor')",
        [org.workspaceId, user.id],
      );

    const admin = await person('admin'),
      member = await person('member'),
      outsider = await person('outsider');
    const otherAdmin = await person('other'),
      frozenAdmin = await person('frozen'),
      sysadmin = await person('sysadmin');
    await pool.query('UPDATE users SET is_system_admin=true WHERE id=$1', [sysadmin.id]);
    const labA = await lab(),
      labB = await lab(),
      frozen = await lab('suspended');
    await join_(labA, admin, 'admin');
    await join_(labA, member, 'member');
    await join_(labB, otherAdmin, 'admin');
    await join_(frozen, frozenAdmin, 'admin');
    await spaceMember(labA, member);

    // B1: running the schema again keeps what the old tables hold.
    const content = async () =>
      Promise.all(
        [
          'users',
          'organizations',
          'organization_members',
          'workspace_members',
          'workspace_registry',
          'chemicals',
        ].map(async (t) => [
          t,
          (
            await pool.query(
              `SELECT count(*)::int AS n, md5(coalesce(string_agg(t::text, ',' ORDER BY t::text), '')) AS sum FROM ${t} t`,
            )
          ).rows[0],
        ]),
      );
    await pool.query(schema); // the older backfills add rows for the accounts created above, once
    const before = await content();
    await pool.query(schema);
    assert.deepEqual(await content(), before, 'B1 second schema run changed existing rows');

    const url = (org, tail = '') => `/api/orgs/${org.slug}/catalog${tail}`;
    const add = (who, org, body) => call(url(org), 'POST', body, who.cookie);
    const field = (who, org, name, unit = '') => add(who, org, { kind: 'field', name, unit });
    const type = (who, org, name) => add(who, org, { kind: 'analysis_type', name });
    const read = (who, org) => call(url(org), 'GET', undefined, who.cookie);
    const byWorkspace = (who, workspaceId) =>
      call(
        `/api/lab-catalog${workspaceId ? `?workspace=${workspaceId}` : ''}`,
        'GET',
        undefined,
        who.cookie,
      );
    const header = (who, org, body) =>
      call(`/api/orgs/${org.slug}/report-header`, 'PUT', body, who.cookie);
    const builtIn = (who, org, name, hidden) =>
      call(url(org, '/built-in'), 'PUT', { name, hidden }, who.cookie);
    const EMPTY = {
      fields: [],
      types: [],
      hiddenBuiltIns: [],
      header: { name: '', parent: '', address: '' },
    };

    assert.deepEqual((await read(admin, labA)).data, EMPTY);

    // A1: an admin adds, edits, deletes, hides and saves the report header.
    const made = await field(admin, labA, '  Điện   áp ', 'V');
    assert.equal(made.status, 201);
    assert.deepEqual(
      { name: made.data.item.name, unit: made.data.item.unit },
      { name: 'Điện áp', unit: 'V' },
    );
    const fieldId = made.data.item.id;
    const madeType = await type(admin, labA, 'Zeta');
    assert.equal(madeType.status, 201);
    const typeId = madeType.data.item.id;
    const edited = await call(
      url(labA, `/${fieldId}`),
      'PATCH',
      { name: 'Điện áp đặt', unit: 'kV' },
      admin.cookie,
    );
    assert.equal(edited.status, 200);
    assert.deepEqual(
      { name: edited.data.item.name, unit: edited.data.item.unit },
      { name: 'Điện áp đặt', unit: 'kV' },
    );
    assert.equal((await builtIn(admin, labA, 'TEM', true)).status, 200);
    assert.equal((await builtIn(admin, labA, 'TEM', true)).status, 200, 'hiding twice is harmless');
    assert.equal((await builtIn(admin, labA, 'BET', true)).status, 200);
    assert.equal((await builtIn(admin, labA, 'BET', false)).status, 200);
    const head = {
      name: 'Phòng thí nghiệm Vật liệu',
      parent: 'Trường Đại học A',
      address: '1 Đường B',
    };
    assert.equal((await header(admin, labA, head)).status, 200);
    const full = (await read(admin, labA)).data;
    assert.deepEqual(full.fields, [{ id: fieldId, name: 'Điện áp đặt', unit: 'kV' }]);
    assert.deepEqual(full.types, [{ id: typeId, name: 'Zeta' }]);
    assert.deepEqual(full.hiddenBuiltIns, ['TEM']);
    assert.deepEqual(full.header, head);

    // A2: a member reads the same catalog and every write is refused.
    assert.deepEqual((await read(member, labA)).data, full);
    assert.deepEqual((await byWorkspace(member, labA.workspaceId)).data, full);
    const writes = (who) => [
      field(who, labA, 'X'),
      type(who, labA, 'X'),
      call(url(labA, `/${fieldId}`), 'PATCH', { name: 'Hijack', unit: '' }, who.cookie),
      call(url(labA, `/${fieldId}`), 'DELETE', undefined, who.cookie),
      builtIn(who, labA, 'SEM', true),
      header(who, labA, { name: 'Hijack', parent: '', address: '' }),
    ];
    for (const r of await Promise.all(writes(member)))
      assert.equal(r.status, 403, 'A2 member write');
    assert.deepEqual((await read(admin, labA)).data, full, 'A2 data changed');

    // A3: outsiders (other lab admin, system admin, no lab).
    for (const who of [outsider, otherAdmin, sysadmin]) {
      const r = await read(who, labA);
      assert.equal(r.status, 404, 'A3 lab route read');
      for (const w of await Promise.all(writes(who)))
        assert.equal(w.status, 404, 'A3 lab route write');
      const by = await byWorkspace(who, labA.workspaceId);
      assert.equal(by.status, 403, 'A3 by workspace id');
      assert.ok(!JSON.stringify([r.data, by.data]).includes('Điện áp'), 'A3 content leaked');
    }

    // A4: another lab's item id through one's own slug is not found.
    assert.equal(
      (
        await call(
          url(labB, `/${fieldId}`),
          'PATCH',
          { name: 'Hijack', unit: '' },
          otherAdmin.cookie,
        )
      ).status,
      404,
    );
    assert.equal(
      (await call(url(labB, `/${fieldId}`), 'DELETE', undefined, otherAdmin.cookie)).status,
      404,
    );
    assert.equal(
      (await call(url(labB, `/${typeId}`), 'DELETE', undefined, otherAdmin.cookie)).status,
      404,
    );
    assert.equal(
      (await call(url(labA, '/not-a-uuid'), 'DELETE', undefined, admin.cookie)).status,
      404,
    );
    assert.deepEqual((await read(admin, labA)).data, full, 'A4 data changed');

    // A5: no session, or a request from another site.
    assert.equal((await call(url(labA))).status, 401);
    assert.equal((await call(`/api/lab-catalog?workspace=${labA.workspaceId}`)).status, 401);
    assert.equal((await call(url(labA), 'POST', { kind: 'field', name: 'X' })).status, 401);
    for (const headers of [
      { origin: 'https://evil.example' },
      { 'sec-fetch-site': 'cross-site' },
    ]) {
      assert.equal(
        (await call(url(labA), 'POST', { kind: 'field', name: 'X' }, admin.cookie, headers)).status,
        403,
        'A5 origin',
      );
    }
    assert.deepEqual((await read(admin, labA)).data, full, 'A5 data changed');

    // A6: a suspended lab can be read but not written.
    const frozenItem = randomUUID();
    await pool.query(
      "INSERT INTO lab_catalog(id,organization_id,kind,name,unit,name_key,unit_key) VALUES($1,$2,'field','pH','','ph','')",
      [frozenItem, frozen.id],
    );
    assert.equal((await read(frozenAdmin, frozen)).status, 200);
    assert.equal((await byWorkspace(frozenAdmin, frozen.workspaceId)).status, 200);
    for (const r of await Promise.all([
      field(frozenAdmin, frozen, 'X'),
      header(frozenAdmin, frozen, head),
      builtIn(frozenAdmin, frozen, 'SEM', true),
      call(url(frozen, `/${frozenItem}`), 'PATCH', { name: 'X', unit: '' }, frozenAdmin.cookie),
      call(url(frozen, `/${frozenItem}`), 'DELETE', undefined, frozenAdmin.cookie),
    ])) {
      assert.equal(r.status, 403);
      assert.equal(r.data.code, 'suspended');
    }

    // A7: a personal workspace has no catalog.
    for (const id of [null, admin.id]) {
      const r = await byWorkspace(admin, id);
      assert.equal(r.status, 200);
      assert.deepEqual(r.data, EMPTY, 'A7');
    }

    // A8: someone in two labs gets the catalog of the lab that owns the workspace.
    await join_(labB, member, 'member');
    await spaceMember(labB, member);
    assert.equal((await field(otherAdmin, labB, 'Lực ép', 'MPa')).status, 201);
    const inB = (await byWorkspace(member, labB.workspaceId)).data;
    assert.deepEqual(
      inB.fields.map((f) => f.name),
      ['Lực ép'],
    );
    assert.deepEqual(inB.types, []);
    assert.deepEqual(inB.hiddenBuiltIns, []);
    assert.deepEqual(inB.header, EMPTY.header);
    assert.deepEqual((await byWorkspace(member, labA.workspaceId)).data, full);

    // B2: same name ignoring case and spaces, same unit keeping case; the two "micro" letters are one.
    assert.equal((await field(admin, labA, 'Nhiệt độ', 'M')).status, 201);
    const same = await field(admin, labA, ' nhiệt   ĐỘ ', 'M');
    assert.equal(same.status, 409);
    assert.equal(same.data.code, 'duplicate');
    assert.equal(
      (await field(admin, labA, 'Nhiệt độ'.normalize('NFD'), 'M')).status,
      409,
      'B2 decomposed Vietnamese',
    );
    assert.equal((await field(admin, labA, 'Nhiệt độ', 'm')).status, 201, 'B2 units keep case');
    assert.equal((await field(admin, labA, 'Thể tích', '\u00b5L')).status, 201);
    assert.equal((await field(admin, labA, 'Thể tích', '\u03bcL')).status, 409, 'B2 micro sign');
    assert.equal(
      (await field(otherAdmin, labB, 'Nhiệt độ', 'M')).status,
      201,
      'B2 other lab is separate',
    );
    assert.equal((await type(admin, labA, 'zeta')).status, 409);
    const clash = await call(
      url(labA, `/${fieldId}`),
      'PATCH',
      { name: 'nhiệt độ', unit: 'M' },
      admin.cookie,
    );
    assert.equal(clash.status, 409);
    assert.equal(clash.data.code, 'duplicate');
    assert.equal(
      (
        await call(
          url(labA, `/${fieldId}`),
          'PATCH',
          { name: 'ĐIỆN ÁP ĐẶT', unit: 'kV' },
          admin.cookie,
        )
      ).status,
      200,
      'renaming only the case of itself',
    );

    // B3: two adds of the same field at once.
    const twice = await Promise.all([
      field(admin, labA, 'Tốc độ', 'rpm'),
      field(admin, labA, 'tốc độ', 'rpm'),
    ]);
    assert.deepEqual(twice.map((r) => r.status).sort(), [201, 409], 'B3');

    // B5: over the limit or the wrong kind of value.
    for (const body of [
      { kind: 'field', name: '' },
      { kind: 'field', name: '   ' },
      { kind: 'field', name: 'x'.repeat(61) },
      { kind: 'field', name: 'x', unit: 'u'.repeat(21) },
      { kind: 'field', name: 5 },
      { kind: 'field', name: 'x', unit: 5 },
      { kind: 'other', name: 'x' },
      { name: 'x' },
      { kind: 'analysis_type', name: 'x'.repeat(31) },
      { kind: 'analysis_type', name: '' },
    ])
      assert.equal(
        (await add(admin, labA, body)).status,
        400,
        `B5 ${JSON.stringify(body).slice(0, 60)}`,
      );
    for (const body of [{}, { name: 'x' }, { unit: 'x' }, { name: 'x', unit: null }]) {
      assert.equal(
        (await call(url(labA, `/${fieldId}`), 'PATCH', body, admin.cookie)).status,
        400,
        `B5 patch ${JSON.stringify(body)}`,
      );
    }
    for (const body of [
      { name: 'x'.repeat(121), parent: '', address: '' },
      { name: '', parent: 'x'.repeat(121), address: '' },
      { name: '', parent: '', address: 'x'.repeat(201) },
      { name: 1, parent: '', address: '' },
      { name: 'x' },
    ])
      assert.equal(
        (await header(admin, labA, body)).status,
        400,
        `B5 header ${JSON.stringify(body).slice(0, 60)}`,
      );
    assert.equal(
      (
        await header(otherAdmin, labB, {
          name: 'x'.repeat(120),
          parent: 'y'.repeat(120),
          address: 'z'.repeat(200),
        })
      ).status,
      200,
      'B5 at the limit',
    );
    assert.equal(
      (await field(admin, labA, 'x'.repeat(60), 'u'.repeat(20))).status,
      201,
      'B5 at the limit',
    );
    assert.equal((await builtIn(admin, labA, 'SEM', 'yes')).status, 400);
    assert.equal((await builtIn(admin, labA, 'Nope', true)).status, 400);
    assert.equal((await read(admin, labA)).data.header.name, head.name, 'B5 header changed');

    // B6: a custom type may not repeat a built-in one, and "Khác" stays.
    for (const name of ['XRD', ' xrd ', 'Khác', 'uv-vis'])
      assert.equal((await type(admin, labA, name)).status, 400, `B6 ${name}`);
    assert.equal((await builtIn(admin, labA, 'Khác', true)).status, 400, 'B6 Khác');
    assert.deepEqual((await read(admin, labA)).data.hiddenBuiltIns, ['TEM']);

    // B4: the limits hold when two admins add at the same moment.
    const count = async (org, kind) =>
      (
        await pool.query(
          'SELECT count(*)::int AS n FROM lab_catalog WHERE organization_id=$1 AND kind=$2 AND hidden=false',
          [org.id, kind],
        )
      ).rows[0].n;
    const fill = async (org, kind, upTo) =>
      pool.query(
        `INSERT INTO lab_catalog(id,organization_id,kind,name,unit,name_key,unit_key)
       SELECT gen_random_uuid(),$1,$2,'Filler '||g,'','filler '||g,'' FROM generate_series(1,$3::int) g`,
        [org.id, kind, upTo - (await count(org, kind))],
      );
    for (const [kind, limit, make] of [
      ['field', 100, field],
      ['analysis_type', 30, type],
    ]) {
      await fill(labA, kind, limit - 1);
      const race = await Promise.all([
        make(admin, labA, `Last A ${kind[0]}`),
        make(admin, labA, `Last B ${kind[0]}`),
      ]);
      assert.deepEqual(race.map((r) => r.status).sort(), [201, 409], `B4 ${kind}`);
      assert.equal(race.find((r) => r.status === 409).data.code, 'limit');
      assert.equal(await count(labA, kind), limit);
    }
    // Hidden built-ins do not use up the custom limit, and hiding still works when it is full.
    assert.equal((await builtIn(admin, labA, 'SEM', true)).status, 200);

    // C4: editing and deleting a catalog item leaves what projects already hold.
    const space = `/api/workspace?workspace=${labA.workspaceId}`;
    const doc = async () => (await call(space, 'GET', undefined, member.cookie)).data;
    const empty = await doc();
    const project = {
      id: 'pc4',
      name: 'C4',
      status: 'active',
      children: [],
      samples: [],
      processes: [
        {
          id: 'pr',
          name: 'P',
          steps: [{ id: 'ps', title: 'S', fields: [{ id: 'f1', name: 'Điện áp', unit: 'V' }] }],
        },
      ],
    };
    assert.equal(
      (
        await call(
          space,
          'PUT',
          {
            data: { projects: [project], charts: [] },
            revision: empty.revision,
            baseHashes: empty.hashes,
          },
          member.cookie,
        )
      ).status,
      200,
    );
    const stored = (await doc()).data;
    assert.equal(
      (
        await call(
          url(labA, `/${fieldId}`),
          'PATCH',
          { name: 'C4 renamed', unit: 'mV' },
          admin.cookie,
        )
      ).status,
      200,
    );
    assert.deepEqual((await doc()).data, stored, 'C4 edit');

    // Deleting a field and a custom type frees them.
    assert.equal(
      (await call(url(labA, `/${fieldId}`), 'DELETE', undefined, admin.cookie)).status,
      200,
    );
    assert.equal(
      (await call(url(labA, `/${typeId}`), 'DELETE', undefined, admin.cookie)).status,
      200,
    );
    assert.equal(
      (await call(url(labA, `/${typeId}`), 'DELETE', undefined, admin.cookie)).status,
      404,
    );
    assert.deepEqual((await doc()).data, stored, 'C4 delete');

    // D3: a result deleted before its type left the catalog can still be brought back and saved.
    const nmr = await type(admin, labA, 'NMR');
    assert.equal(nmr.status, 201);
    const save = async (analyses) => {
      const now = await doc();
      return (
        await call(
          space,
          'PUT',
          {
            data: { projects: [{ ...project, analyses }], charts: [] },
            revision: now.revision,
            baseHashes: now.hashes,
          },
          member.cookie,
        )
      ).status;
    };
    const result = { id: 'an1', type: 'NMR', title: 'r', files: [], links: [], created: 1 };
    assert.equal(await save([result]), 200, 'D3 save');
    assert.equal(await save([]), 200, 'D3 delete');
    assert.equal(
      (await call(url(labA, `/${nmr.data.item.id}`), 'DELETE', undefined, admin.cookie)).status,
      200,
    );
    assert.equal(await save([result]), 200, 'D3 undo');
    // D4: the server still refuses a type that is not a short text.
    for (const bad of ['', '   ', 'x'.repeat(31), 7, 'a\u0001b'])
      assert.equal(await save([{ ...result, type: bad }]), 400, `D4 ${JSON.stringify(bad)}`);
    assert.equal((await type(admin, labA, 'a\u0001b')).status, 400, 'D4 catalog name');
    assert.equal((await type(admin, labA, 'Zeta')).status, 201);

    // B7: deleting a lab takes its catalog and leaves the others.
    const inBCount = await count(labB, 'field');
    await pool.query('DELETE FROM workspace_registry WHERE organization_id=$1', [labA.id]);
    await pool.query('DELETE FROM organizations WHERE id=$1', [labA.id]);
    assert.equal(
      (
        await pool.query('SELECT count(*)::int AS n FROM lab_catalog WHERE organization_id=$1', [
          labA.id,
        ])
      ).rows[0].n,
      0,
      'B7',
    );
    assert.equal(await count(labB, 'field'), inBCount, 'B7 other lab');
  } finally {
    server?.kill();
    await pool
      .query('DELETE FROM workspace_registry WHERE organization_id = ANY($1::uuid[])', [orgIds])
      .catch(() => {});
    await pool
      .query('DELETE FROM organizations WHERE id = ANY($1::uuid[])', [orgIds])
      .catch(() => {});
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]).catch(() => {});
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
