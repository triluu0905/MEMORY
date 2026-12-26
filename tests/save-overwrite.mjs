import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { build } from 'esbuild';
import { workspaceRoutes } from '../dist-server/server/routes/workspace.js';

// D-69: a tab that keeps saving without a reload must never overwrite, delete or bring back other people's work.
// Runs the real browser store (src/lib/workspace.ts) against the real save route, with an in-memory repository.
const bundle = await build({ entryPoints: [new URL('../src/lib/workspace.ts', import.meta.url).pathname], bundle: true, format: 'esm', write: false });
const Store = (await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`)).workspace.constructor;
const handler = method => workspaceRoutes.find(r => r.method === method && r.pattern.test('/api/workspace')).handler;
const proj = (id, extra = {}) => ({ id, name: id, status: 'running', samples: [], processes: [], children: [], ...extra });

function lab({ privileged = true, projects = [proj('pa'), proj('pb')], charts = [] } = {}) {
  let db = { data: { projects, charts }, revision: '1' }, broken = false;
  const repos = {
    projects: { recordChanges: async () => {} },
    workspaces: {
      load: async () => structuredClone(db),
      accessRow: async () => ({ kind: 'business', org_role: privileged ? 'admin' : 'member', workspace_role: 'editor' }),
      projectRoles: async (_workspace, user) => new Map([[user === 'alice' ? 'pa' : 'pb', 'owner']]),
      save: async (_owner, revision, data) => {
        if (broken) throw new Error('database went away');
        if (Number(db.revision) !== revision) return { conflict: true };
        db = { data: structuredClone(data), revision: String(revision + 1) };
        return { conflict: false, revision: db.revision };
      }
    }
  };
  const deps = { repos, access: { forRequest: async () => ({ ownerId: 'w', role: 'editor' }) } };
  const open = async user => {
    const store = new Store();
    const tab = { status: 0, message: '' };
    store.onStatus = message => { tab.message = message; };
    // Like server.ts: an error that nobody handled answers 500.
    const failed = res => () => { res.writeHead(500); res.end('{"error":"internal_error"}'); };
    const via = async run => {
      globalThis.fetch = async (_url, options = {}) => {
        const req = Object.assign(Readable.from(options.body ? [Buffer.from(options.body)] : []), { headers: {} });
        let body;
        const res = { writeHead: status => { tab.status = status; }, end: text => { body = text; } };
        await handler(options.method ?? 'GET')({ req, res, url: new URL('http://x/api/workspace'), deps, account: { id: user, name: user } }).catch(failed(res));
        return new Response(body, { status: tab.status, headers: { 'content-type': 'application/json' } });
      };
      return run();
    };
    tab.data = structuredClone(await via(() => store.load()));
    tab.save = async change => { change(tab.data); await via(async () => { store.save(tab.data); await store.flush(); }); return tab.status; };
    return tab;
  };
  return { open, breakDatabase: on => { broken = on; }, names: () => db.data.projects.map(p => p.name), db: () => db.data };
}
const rename = (id, name) => data => { data.projects.find(p => p.id === id).name = name; };

for (const privileged of [true, false]) {
  test(`repeated saves keep another person's edit (${privileged ? 'admins' : 'project owners'})`, async () => {
    const w = lab({ privileged }), a = await w.open('alice'), b = await w.open('bob');
    assert.equal(await a.save(rename('pa', 'A1')), 200);
    for (const name of ['B1', 'B2', 'B3']) {
      assert.equal(await b.save(rename('pb', name)), 200);
      assert.deepEqual(w.names(), ['A1', name]);
      assert.match(b.message, /Có thay đổi mới/, 'the tab keeps saying it is out of date');
    }
    // alice is now behind on pb and keeps working too
    for (const name of ['A2', 'A3']) assert.equal(await a.save(rename('pa', name)), 200);
    assert.deepEqual(w.names(), ['A3', 'B3']);
  });
}
test('repeated saves keep a project the tab has never seen', async () => {
  const w = lab(), a = await w.open('alice'), b = await w.open('bob');
  assert.equal(await a.save(d => d.projects.push(proj('new'))), 200);
  for (const name of ['B1', 'B2']) assert.equal(await b.save(rename('pb', name)), 200);
  assert.deepEqual(w.names(), ['pa', 'B2', 'new']);
  assert.match(b.message, /Có thay đổi mới/);
});
test('repeated saves do not bring back a project deleted elsewhere', async () => {
  const w = lab(), a = await w.open('alice'), b = await w.open('bob');
  assert.equal(await a.save(d => { d.projects = d.projects.filter(p => p.id !== 'pa'); }), 200);
  for (const name of ['B1', 'B2']) assert.equal(await b.save(rename('pb', name)), 200);
  assert.deepEqual(w.names(), ['B2']);
});
test('repeated saves keep charts added or edited elsewhere', async () => {
  const w = lab({ charts: [{ id: 'c1', title: 'one' }] }), a = await w.open('alice'), b = await w.open('bob');
  assert.equal(await a.save(d => { d.charts[0].title = 'edited'; d.charts.push({ id: 'c2', title: 'two' }); }), 200);
  for (const name of ['B1', 'B2']) assert.equal(await b.save(rename('pb', name)), 200);
  assert.deepEqual(w.db().charts.map(c => c.title), ['edited', 'two']);
});
test('editing an out-of-date project is refused, not overwritten', async () => {
  const w = lab(), a = await w.open('alice'), b = await w.open('bob');
  assert.equal(await a.save(rename('pa', 'A1')), 200);
  assert.equal(await b.save(rename('pb', 'B1')), 200);
  assert.equal(await b.save(rename('pa', 'late')), 409);
  assert.deepEqual(w.names(), ['A1', 'B1']);
});
test('one tab alone can still edit, reorder, add and delete', async () => {
  const w = lab(), a = await w.open('alice');
  assert.equal(await a.save(d => d.projects.reverse()), 200);
  assert.deepEqual(w.names(), ['pb', 'pa']);
  assert.equal(await a.save(d => d.projects.push(proj('new'))), 200);
  assert.equal(await a.save(rename('new', 'N1')), 200);
  assert.equal(await a.save(d => { d.projects = d.projects.filter(p => p.id !== 'pa'); }), 200);
  assert.deepEqual(w.names(), ['pb', 'N1']);
  assert.equal(a.message, 'Đã lưu');
});
// specs/project-rows/ACCEPTANCE.md K22: the person must learn that nothing was saved, and trying again must work.
test('a save that fails in the middle is never reported as saved', async () => {
  const w = lab(), a = await w.open('alice');
  w.breakDatabase(true);
  assert.equal(await a.save(rename('pa', 'A1')), 500);
  assert.match(a.message, /Chưa lưu được/);
  assert.deepEqual(w.names(), ['pa', 'pb']);
  w.breakDatabase(false);
  assert.equal(await a.save(() => {}), 200);
  assert.equal(a.message, 'Đã lưu');
  assert.deepEqual(w.names(), ['A1', 'pb']);
});
