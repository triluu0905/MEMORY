import assert from 'node:assert/strict';
import test from 'node:test';
import { treeMenuItems, treeRows } from '../dist-server/src/shell/tree-rows.js';

const projects = [
  { id: 'a', name: 'A', children: [{ id: 'a1', name: 'A1', status: 'done' }] },
  { id: 'b', name: 'B' },
  { id: 'c', name: 'C', archived: 1 },
];
const name = (p) => `<span class="nm">${p.name}</span>`;

test('a row offers the menu only to a person who may edit it', () => {
  const html = treeRows(projects, { visible: () => true, canEdit: (id) => id === 'a', name });
  assert.equal(html.match(/data-act="treeMenu"/g).length, 1);
  assert.equal(html.match(/class="pa-ro"/g).length, 2);
  assert.doesNotMatch(html, /data-pid="c"/);
});

test('the menu moves a project only among its own level', () => {
  const state = (pid) =>
    Object.fromEntries(treeMenuItems(projects, pid).map((item) => [item.act, item.disabled]));
  assert.equal(state('a').moveUp, true);
  assert.equal(state('a').moveDown, false);
  assert.deepEqual([state('a1').moveUp, state('a1').moveDown], [true, true]);
  assert.equal(treeMenuItems(projects, 'a1')[3].label, 'Mở lại');
  assert.deepEqual(treeMenuItems(projects, 'none'), []);
});
