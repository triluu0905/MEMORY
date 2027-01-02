import assert from 'node:assert/strict';
import test from 'node:test';
import { canEdit, filterNodes, flatten, grantDialogHtml, isMine, manages, noteHtml, readOnlyBannerHtml, relation, visibleIds, workspacePageHtml } from '../dist-server/src/access/project-access-pure.js';

// D-27 step 6: P18 (my projects vs Workspace), P19 (follow), P20 (mine only), P23 (escaping).
const EVIL = '<img src=x onerror=alert(1)>';
const tree = [
  { id: 'a', name: 'Alpha', status: 'running', children: [{ id: 'a1', name: 'Alpha child', status: 'running', children: [] }] },
  { id: 'b', name: EVIL, status: 'done', children: [] },
  { id: 'c', name: 'Gamma', status: 'running', archived: 1, children: [] }
];
const nodes = flatten(tree);
const row = (projectId, userId, name, role) => ({ projectId, userId, name, role });
const model = (extra = {}) => ({
  me: 'me', wsRole: 'editor', privileged: false, follows: [], requested: [],
  members: [row('a', 'me', 'Minh', 'owner'), row('b', 'other', EVIL, 'owner')], ...extra
});

test('P18 a person edits their own projects and children, not others', () => {
  const m = model();
  assert.equal(canEdit(m, nodes, 'a'), true);
  assert.equal(canEdit(m, nodes, 'a1'), true, 'rights flow down');
  assert.equal(canEdit(m, nodes, 'b'), false);
  assert.deepEqual(nodes.filter(n => isMine(m, nodes, n.id)).map(n => n.id), ['a', 'a1']);
  assert.equal(manages(m, nodes, 'a1'), true); assert.equal(manages(m, nodes, 'b'), false);
});

test('P18 an admin edits everything but "mine" stays honest; a viewer edits nothing', () => {
  const admin = model({ privileged: true });
  assert.equal(canEdit(admin, nodes, 'b'), true);
  assert.equal(isMine(admin, nodes, 'b'), false);
  assert.equal(relation(admin, nodes, 'b'), 'admin');
  const viewer = model({ wsRole: 'viewer', privileged: false });
  assert.equal(canEdit(viewer, nodes, 'a'), false);
  assert.equal(manages(viewer, nodes, 'a'), false);
  assert.equal(readOnlyBannerHtml(viewer, nodes, 'a').includes('data-pa="ask"'), false, 'a viewer cannot ask');
});

test('P19 and P20 follow pins a project without giving rights or counting it as mine', () => {
  const m = model({ follows: ['b'] });
  assert.equal(relation(m, nodes, 'b'), 'follow');
  assert.equal(canEdit(m, nodes, 'b'), false);
  assert.equal(isMine(m, nodes, 'b'), false, 'P20: not counted');
  assert.deepEqual([...visibleIds(m, nodes)].sort(), ['a', 'a1', 'b']);
  const noFollow = visibleIds(model(), nodes);
  assert.equal(noFollow.has('b'), false);
  // a followed child keeps its ancestors visible so the tree stays readable
  const child = visibleIds(model({ members: [], follows: ['a1'] }), nodes);
  assert.deepEqual([...child].sort(), ['a', 'a1']);
});

test('P18 the Workspace page lists everything, filters by owner, status, text and mine, and hides archived', () => {
  const m = model();
  const ids = f => filterNodes(m, nodes, { q: '', owner: '', status: '', mine: false, ...f }).map(n => n.id);
  assert.deepEqual(ids({}), ['a', 'a1', 'b']);
  assert.deepEqual(ids({ owner: 'other' }), ['b']);
  assert.deepEqual(ids({ status: 'done' }), ['b']);
  assert.deepEqual(ids({ mine: true }), ['a', 'a1']);
  assert.deepEqual(ids({ q: 'ALPHA' }), ['a', 'a1']);
  assert.deepEqual(ids({ q: 'minh' }), ['a', 'a1'], 'search also matches the owner name');
});

test('P23 project names, owner names and notification text are escaped', () => {
  const m = model();
  const page = workspacePageHtml(m, nodes, { q: EVIL, owner: '', status: '', mine: false });
  assert.equal(page.includes('<img'), false);
  assert.equal(page.includes('&lt;img'), true);
  const banner = readOnlyBannerHtml(m, nodes, 'b');
  assert.equal(banner.includes('<img'), false);
  const dialog = grantDialogHtml(EVIL, 'b', [row('b', 'other', EVIL, 'owner'), { ...row('b', 'x', EVIL, 'editor'), inherited: true }], [{ id: 'p1', name: EVIL }]);
  assert.equal(dialog.includes('<img'), false);
  const batch = noteHtml({ id: 'n1', kind: 'project_changes_batch', created_at: '2026-11-30T01:00:00Z', read_at: null,
    payload: { actorName: EVIL, projectName: EVIL, projectId: '"><script>', saves: 3, parts: ['samples', EVIL], to: '2026-11-30T01:00:00Z' } });
  const request = noteHtml({ id: 'n2', kind: 'access_request', created_at: '2026-11-30T01:00:00Z', read_at: null,
    payload: { requesterName: EVIL, projectName: EVIL, requestId: '"><script>' } }, iso => iso, true);
  for (const html of [batch, request]) { assert.equal(/<img|<script/i.test(html), false); assert.equal(html.includes('&lt;'), true); }
  assert.equal(request.includes('data-pa="approve"'), true);
  assert.equal(noteHtml({ id: 'n3', kind: 'access_request', created_at: '', read_at: null, payload: { requesterName: 'x', projectName: 'y', requestId: 'z' } }).includes('data-pa="approve"'), false, 'only owners get the buttons');
});

test('an empty or unknown note kind renders nothing and bad input does not throw', () => {
  assert.equal(noteHtml({ id: 'n', kind: 'other', created_at: '', read_at: null, payload: {} }), '');
  assert.deepEqual(flatten(null), []);
  assert.deepEqual(flatten([{ name: 'no id' }, null]), []);
});

test('grant dialog leaves view-only people out and offers an invite route', () => {
  const me = row('b', 'me', 'Me', 'owner');
  const alone = grantDialogHtml('P', 'b', [me], [{ id: 'me', name: 'Me' }], true);
  assert.equal(alone.includes('Chưa có ai khác trong lab.'), true);
  assert.equal(alone.includes('data-pa="members"'), true);
  const full = grantDialogHtml('P', 'b', [me], [{ id: 'me', name: 'Me' }, { id: 'x', name: 'Xin' }, { id: 'v', name: 'Vera', viewOnly: true }]);
  assert.equal(full.includes('value="x"'), true);
  assert.equal(full.includes('Vera'), false);
  assert.equal(full.includes('data-pa="members"'), false, 'only people who can invite get the link');
});
