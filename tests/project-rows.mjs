import assert from 'node:assert/strict';
import test from 'node:test';
import { assembleWorkspace, splitWorkspace } from '../dist-server/server/project-rows.js';
import { workspaceHashes } from '../dist-server/server/project-merge.js';
import { FULL, withLists } from './helpers/workspace-samples.mjs';

// specs/project-rows/ACCEPTANCE.md, step 2, pure part. No database.
const shuffled = (rows) => ({ ...rows, projects: [...rows.projects].reverse(), charts: [...rows.charts].reverse() });

test('K1 split then assemble gives the same document, whatever order the rows arrive in', () => {
  const before = structuredClone(FULL);
  const rows = splitWorkspace(FULL);
  assert.deepEqual(FULL, before, 'input is not modified');
  assert.deepEqual(rows.problems, []);
  assert.equal(rows.projects.length, 6);
  assert.deepEqual(rows.projects.find((p) => p.id === 'a1x').parentId, 'a1');
  assert.ok(rows.projects.every((p) => !('children' in p.data)));
  assert.deepEqual(assembleWorkspace(shuffled(rows)), withLists(FULL));
});

test('K2 empty and partial documents', () => {
  for (const doc of [{}, { projects: [] }, { charts: [] }, { user: {}, projects: [], charts: [] }]) {
    const rows = splitWorkspace(doc);
    assert.deepEqual(rows.problems, []);
    assert.deepEqual(assembleWorkspace(rows), withLists(doc));
  }
});

test('K3 unknown shared fields stay in the shared part', () => {
  assert.deepEqual(splitWorkspace(FULL).rest.laterField, FULL.laterField);
  assert.ok(!('projects' in splitWorkspace(FULL).rest) && !('charts' in splitWorkspace(FULL).rest));
});

test('K4 a project without an id, or with a repeated id, is refused with its place', () => {
  const cases = [
    [{ projects: [{ id: 'a', children: [{ name: 'no id' }] }] }, /thiếu id: projects\[0\]\.children\[0\]/],
    [{ projects: [{ id: 7 }] }, /thiếu id: projects\[0\]/],
    [{ projects: [{ id: '' }] }, /thiếu id/],
    [{ projects: [null] }, /thiếu id/],
    [{ projects: [{ id: 'a' }, { id: 'b', children: [{ id: 'a' }] }] }, /trùng id "a": projects\[1\]\.children\[0\]/],
    [{ projects: { a: 1 } }, /không phải danh sách/],
    [{ projects: [{ id: 'a', children: null }] }, /projects\[0\]\.children không phải danh sách/],
    [[], /không phải một đối tượng/],
    [null, /không phải một đối tượng/],
  ];
  for (const [doc, message] of cases) assert.match(splitWorkspace(doc).problems.join('\n'), message);
});

test('K5 charts: missing or repeated id is refused, a deleted project is only noted', () => {
  assert.match(splitWorkspace({ charts: [{ name: 'x' }] }).problems.join(), /biểu đồ thiếu id: charts\[0\]/);
  assert.match(splitWorkspace({ charts: [{ id: 'k' }, { id: 'k' }] }).problems.join(), /biểu đồ trùng id "k"/);
  assert.match(splitWorkspace({ charts: {} }).problems.join(), /charts không phải danh sách/);
  const rows = splitWorkspace(FULL);
  assert.deepEqual(rows.detachedCharts, ['k3']);
  assert.deepEqual(rows.charts.map((c) => c.projectId), ['a1', null, null]);
  assert.equal(rows.charts[2].data.project, 'gone', 'the chart keeps what the browser sent');
});

test('K10 row hashes equal the hashes browsers already hold', () => {
  const rows = splitWorkspace(FULL);
  const fromRows = Object.fromEntries([...rows.projects.map((p) => [p.id, p.hash]), ...rows.charts.map((c) => [`chart:${c.id}`, c.hash])]);
  assert.deepEqual(fromRows, workspaceHashes(FULL));
  assert.deepEqual(workspaceHashes(assembleWorkspace(rows)), workspaceHashes(FULL));
});

test('assembling stops instead of dropping a project that cannot reach the top', () => {
  const row = (id, parentId) => ({ id, parentId, position: 0, data: { id } });
  for (const projects of [[row('a', 'missing')], [row('a', 'b'), row('b', 'a')]])
    assert.throws(() => assembleWorkspace({ rest: {}, projects, charts: [] }), /không nối được về gốc/);
});
