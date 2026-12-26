import assert from 'node:assert/strict';
import test from 'node:test';
import { UndoHistory, UNDO_LIMIT } from '../dist-server/src/lib/undo-history.js';

const mk = () => ({
  projects: [
    {
      id: 'p1',
      name: 'A',
      updated: 'x',
      samples: [
        { id: 's1', code: 'A1' },
        { id: 's2', code: 'A2' },
      ],
    },
  ],
  charts: [],
});
const run = () => {
  const data = mk();
  return { data, h: new UndoHistory(() => data) };
};
const codes = (d) => d.projects[0].samples.map((s) => s.code);

test('add, delete, reorder and edit undo and redo in order', () => {
  const { data, h } = run();
  const list = data.projects[0].samples;
  list.push({ id: 's3', code: 'A3' });
  h.commit();
  list.splice(0, 2);
  h.commit();
  data.projects[0].name = 'B';
  h.commit();
  data.projects.push({ id: 'p2', name: 'N', samples: [] });
  h.commit();
  list.unshift({ id: 's4', code: 'A4' });
  list.reverse();
  h.commit();
  const end = JSON.stringify(data);
  for (let i = 0; i < 5; i++) assert.equal(h.run('undo').ok, true);
  assert.deepEqual(data, mk());
  assert.equal(h.run('undo'), null);
  for (let i = 0; i < 5; i++) assert.equal(h.run('redo').ok, true);
  assert.equal(JSON.stringify(data), end);
  assert.equal(data.projects[0].samples, list, 'live arrays are kept');
});

test('a value changed outside the history refuses the whole step', () => {
  const { data, h } = run();
  data.projects[0].name = 'B';
  data.projects[0].samples[0].code = 'Z';
  h.commit();
  data.projects[0].samples[0].code = 'changed elsewhere';
  assert.equal(h.run('undo').ok, false);
  assert.equal(data.projects[0].name, 'B');
  assert.deepEqual(codes(data), ['changed elsewhere', 'A2']);
});

test('timestamps alone make no step and do not block undo', () => {
  const { data, h } = run();
  data.projects[0].updated = 'y';
  assert.equal(h.commit(), null);
  data.projects[0].name = 'B';
  h.commit();
  data.projects[0].updated = 'z';
  assert.equal(h.run('undo').ok, true);
  assert.equal(data.projects[0].name, 'A');
});

test('keeps 30 steps, a new change drops redo, reset drops all', () => {
  const { data, h } = run();
  for (let i = 0; i < UNDO_LIMIT + 5; i++) {
    data.projects[0].name = `n${i}`;
    h.commit();
  }
  let n = 0;
  while (h.run('undo')) n++;
  assert.equal(n, 30);
  data.projects[0].name = 'new';
  h.commit();
  assert.equal(h.run('redo'), null);
  h.reset();
  assert.equal(h.run('undo'), null);
});
