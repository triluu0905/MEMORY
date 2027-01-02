import assert from 'node:assert/strict';
import test from 'node:test';
import { groupedTree } from '../dist-server/src/shell/place-groups-html.js';
import { sidebarTree } from '../dist-server/server/sidebar-projects.js';

const row = (id, parentId = null, more = {}) => ({ id, parentId, position: 0, name: id, status: null, archived: false, ...more });
const member = { viewer: false, privileged: false };
const ids = (list) => list.map((p) => [p.id, ids(p.children)]);

test('a place lists only my projects, followed ones and their parents', () => {
  const rows = [row('mine'), row('child', 'mine'), row('secret'), row('top'), row('followed', 'top'), row('sibling', 'top')];
  assert.deepEqual(ids(sidebarTree(rows, new Set(['mine']), new Set(['followed']), member)), [
    ['mine', [['child', []]]],
    ['top', [['followed', []]]],
  ]);
  assert.deepEqual(sidebarTree(rows, new Set(), new Set(), member), []);
});

test('an archived project hides what is inside it', () => {
  const rows = [row('a', null, { archived: true }), row('a1', 'a')];
  assert.deepEqual(sidebarTree(rows, new Set(['a']), new Set(), member), []);
});

const project = { id: 'p', name: '<b>', children: [] };
const places = [
  { id: 'u', kind: 'me', name: 'Me', projects: [] },
  { id: 'o', kind: 'shared', name: 'Lan', projects: [project] },
  { id: 't', kind: 'lab', name: 'Team A', org_name: 'Lab', org_slug: 'lab', slug: 'a', projects: [project] },
  { id: 'e', kind: 'lab', name: 'Empty', org_name: 'Other', org_slug: 'other', slug: 'e', projects: [] },
];
const draw = (more) => groupedTree({ places, currentBase: '/me', rows: 'ROWS', closed: new Set(), t: (x) => x, ...more });

test('groups follow the owner, with links into places that are not open', () => {
  const html = draw();
  assert.ok(html.indexOf('Cá nhân') < html.indexOf('>Lab<'));
  assert.ok(html.indexOf('>Lab<') < html.indexOf('Được chia sẻ với tôi'));
  assert.match(html, /href="\/lab\/a\/projects\/p"/);
  assert.match(html, /href="\/w\/o\/projects\/p"/);
  assert.match(html, /· Lan/);
  assert.doesNotMatch(html, /Other|<b>/);
});

test('without the list, or in an unknown place, the plain rows stay', () => {
  assert.equal(draw({ places: null }), 'ROWS');
  assert.equal(draw({ currentBase: '/w/nobody' }), 'ROWS');
});

test('a folded group stays folded', () => {
  assert.match(draw({ closed: new Set(['me']) }), /data-group="me"><summary>/);
});

test('a row is view only unless the person may edit it', () => {
  const rows = [row('f')];
  const [mine] = sidebarTree(rows, new Set(), new Set(['f']), member);
  assert.equal(mine.edit, false);
  assert.equal(sidebarTree(rows, new Set(), new Set(['f']), { viewer: false, privileged: true })[0].edit, true);
  assert.equal(sidebarTree(rows, new Set(['f']), new Set(), { viewer: true, privileged: false })[0].edit, false);
  assert.match(draw({ places: [places[0], { ...places[2], projects: [mine] }] }), /class="pa-ro"/);
});
