import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addField,
  editField,
  moveInSteps,
  removeField,
  setFieldHidden,
  setFieldValue,
} from '../dist-server/src/lib/step-fields.js';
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

test('F13: step fields and their values undo and redo without touching other cells', () => {
  const data = {
    projects: [
      {
        id: 'p1',
        name: 'A',
        updated: 'x',
        processes: [{ id: 'q1', steps: [{ id: 'b1' }] }],
        samples: [
          { id: 's1', steps: [{ id: 't1', note: 'n' }] },
          { id: 's2', steps: [{ id: 't2', values: { old: { v: '1' } } }] },
        ],
      },
    ],
    charts: [],
  };
  const h = new UndoHistory(() => data);
  const step = data.projects[0].processes[0].steps[0];
  const trial = data.projects[0].samples[0].steps[0];
  const id = (n) => () => n;
  const states = [JSON.stringify(data)];
  const change = (run) => {
    run();
    h.commit();
    states.push(JSON.stringify(data));
  };
  change(() => addField(step, { name: 'Điện áp', unit: 'V' }, id('f1')));
  change(() => addField(step, { name: 'Tốc độ', unit: 'rpm' }, id('f2')));
  change(() => setFieldValue(trial, 'f1', '<0,5'));
  change(() => editField(data.projects[0], step, 'f1', { name: 'Thế', unit: 'V' }));
  change(() => moveInSteps([step], 'f2', 0));
  change(() => setFieldHidden(step, 'f1', true));
  change(() => setFieldValue(trial, 'f1', ''));
  change(() => removeField(data.projects[0], step, 'f2'));
  const same = (n) => assert.deepEqual(data, JSON.parse(states[n]), `state ${n}`);
  for (let n = states.length - 2; n >= 0; n--) {
    assert.equal(h.run('undo').ok, true);
    same(n);
  }
  for (let n = 1; n < states.length; n++) {
    assert.equal(h.run('redo').ok, true);
    same(n);
  }
});

test('F45: a field whose id is a built-in property name undoes and redoes like any other', () => {
  const data = { projects: [{ id: 'p1', samples: [{ id: 's1', steps: [{ id: 't1' }] }] }] };
  const h = new UndoHistory(() => data);
  const trial = data.projects[0].samples[0].steps[0];
  setFieldValue(trial, 'f1', '1');
  h.commit();
  setFieldValue(trial, 'constructor', '8');
  h.commit();
  assert.equal(h.run('undo').ok, true);
  assert.deepEqual(trial.values, { f1: { v: '1' } });
  assert.equal(h.run('redo').ok, true);
  assert.equal(trial.values.constructor.v, '8');
});
