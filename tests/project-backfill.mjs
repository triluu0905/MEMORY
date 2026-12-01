import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pg from 'pg';
import { runBackfill } from '../dist-server/server/backfill-projects.js';
import { canonicalHash, flattenProjects, projectHash } from '../dist-server/server/project-tree.js';

// Step 1 of D-27: P14 (backfill is idempotent, workspaces.data untouched, one owner per project),
// P27 (a workspace with no project rows still loads) and the hash round-trip. Disposable database only.
const PROJECTS = [
  { id: 'p1', name: 'A', samples: [{ id: 's1', v: 1.5, tags: ['x'] }], children: [{ id: 'p1a', name: 'A child', children: [] }] },
  { id: 'p2', name: 'B', children: [] }
];
test('project backfill and hashing', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const suffix = Math.random().toString(36).slice(2);
  const users = [], orgs = [];
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    const user = async label => {
      const id = randomUUID(); users.push(id);
      await pool.query("INSERT INTO users(id,email,name,password_salt,password_hash) VALUES($1,$2,$3,'s','h')", [id, `zz-${label}-${suffix}@example.test`, `zz-${label}`]);
      return id;
    };
    const putData = (id, data) => pool.query('INSERT INTO workspaces(user_id,data) VALUES($1,$2) ON CONFLICT (user_id) DO UPDATE SET data=$2', [id, JSON.stringify(data)]);
    const blob = async id => (await pool.query("SELECT md5(data::text) AS h, revision FROM workspaces WHERE user_id=$1", [id])).rows[0];

    // personal workspace: owner is the user
    const solo = await user('solo');
    await pool.query("INSERT INTO workspace_registry(id,kind,owner_user_id,name) VALUES($1,'personal',$1,'zz') ON CONFLICT DO NOTHING", [solo]);
    await putData(solo, { projects: PROJECTS, charts: [] });
    // business workspace: owner is the earliest admin, not a later admin or member
    const first = await user('first'), later = await user('later'), member = await user('member');
    const org = randomUUID(); orgs.push(org);
    await pool.query("INSERT INTO organizations(id,name) VALUES($1,'zz org')", [org]);
    const biz = randomUUID();
    await pool.query("INSERT INTO workspace_registry(id,kind,name,organization_id) VALUES($1,'business','zz lab',$2)", [biz, org]);
    await pool.query("INSERT INTO organization_members(organization_id,user_id,role,joined_at) VALUES($1,$2,'admin','2026-01-01'),($1,$3,'admin','2026-02-01'),($1,$4,'member','2025-12-01')", [org, first, later, member]);
    await putData(biz, { projects: PROJECTS, charts: [] });
    // P27: a third workspace the backfill never saw
    const legacy = await user('legacy');
    await pool.query("INSERT INTO workspace_registry(id,kind,owner_user_id,name) VALUES($1,'personal',$1,'zz') ON CONFLICT DO NOTHING", [legacy]);
    await putData(legacy, { projects: PROJECTS, charts: [] });

    const before = { solo: await blob(solo), biz: await blob(biz), legacy: await blob(legacy) };
    const counts = id => pool.query("SELECT (SELECT count(*)::int FROM project_members WHERE workspace_id=$1 AND role='owner') AS owners, (SELECT count(*)::int FROM project_state WHERE workspace_id=$1) AS states", [id]).then(r => r.rows[0]);
    const first1 = await runBackfill(pool);
    assert.ok(first1.membersAdded >= 9 && first1.statesAdded >= 9);
    for (const id of [solo, biz, legacy]) assert.deepEqual(await counts(id), { owners: 3, states: 3 }, 'one owner and one state per project, children included');
    assert.deepEqual(await blob(solo), before.solo, 'workspaces.data and revision untouched');
    assert.deepEqual(await blob(biz), before.biz);
    const owner = async (id, project) => (await pool.query("SELECT user_id FROM project_members WHERE workspace_id=$1 AND project_id=$2 AND role='owner'", [id, project])).rows[0].user_id;
    assert.equal(await owner(solo, 'p1a'), solo);
    assert.equal(await owner(biz, 'p1'), first);
    assert.equal(await owner(biz, 'p1a'), first);

    // idempotent: second run adds nothing for these workspaces
    const second = await runBackfill(pool);
    assert.equal(second.membersAdded, 0); assert.equal(second.statesAdded, 0);
    for (const id of [solo, biz, legacy]) assert.deepEqual(await counts(id), { owners: 3, states: 3 });
    // an existing owner is never replaced
    await pool.query("UPDATE project_members SET user_id=$2 WHERE workspace_id=$1 AND project_id='p2'", [biz, later]);
    await runBackfill(pool);
    assert.equal(await owner(biz, 'p2'), later);

    // P27: remove all project rows, the workspace data is still readable and unchanged
    await pool.query('DELETE FROM project_members WHERE workspace_id=$1', [legacy]);
    await pool.query('DELETE FROM project_state WHERE workspace_id=$1', [legacy]);
    assert.deepEqual(await blob(legacy), before.legacy);

    // hash round-trip: save to jsonb, load, hash equals; key order and children do not matter
    const stored = (await pool.query('SELECT data FROM workspaces WHERE user_id=$1', [solo])).rows[0].data.projects;
    for (const [i, project] of flattenProjects(stored).entries()) assert.equal(canonicalHash(project.own), canonicalHash(flattenProjects(PROJECTS)[i].own));
    assert.equal(canonicalHash({ b: 1, a: { d: 2, c: 3 } }), canonicalHash({ a: { c: 3, d: 2 }, b: 1 }));
    assert.equal(canonicalHash({ id: 'x', children: [{ id: 'y' }] }), canonicalHash({ id: 'x', children: [] }));
    assert.notEqual(canonicalHash({ id: 'x', n: 1 }), canonicalHash({ id: 'x', n: 2 }));
    const stateHash = (await pool.query("SELECT hash FROM project_state WHERE workspace_id=$1 AND project_id='p1'", [solo])).rows[0].hash;
    assert.equal(stateHash, projectHash(flattenProjects(stored)[0]));
    assert.notEqual(projectHash({ id: 'x', parentId: 'a', own: { id: 'x' } }), projectHash({ id: 'x', parentId: 'b', own: { id: 'x' } }), 'a move changes the merge hash');
  } finally {
    if (orgs.length) await pool.query('DELETE FROM organizations WHERE id = ANY($1)', [orgs]);
    await pool.query('DELETE FROM workspace_registry WHERE organization_id = ANY($1) OR id = ANY($2)', [orgs, users]);
    await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
    await pool.end();
  }
});
