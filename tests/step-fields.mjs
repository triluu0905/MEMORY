// User-made number fields on a procedure step (specs/step-fields). F numbers are rows of ACCEPTANCE.md.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIELDS_MAX, addField, addToSteps, carryValues, cloneFields, copyToSteps, countShared, countValues, editField, editInSteps,
  fieldColumns, fieldNumber, fieldsForNewStep, fieldValue, hasFieldValue, hideInSteps, isFieldId, moveInSteps, removeField,
  removeFromSteps, sameUnit, setFieldHidden, setFieldValue, sharedFields, spreadFields,
} from '../dist-server/src/lib/step-fields.js';

let n = 0;
const newId = () => 'new' + ++n;
const field = (id, name, unit = '', hidden) => ({ id, name, unit, ...(hidden ? { hidden } : {}) });
const step = (id, ...fields) => ({ id, fields });
const trial = (values, more = {}) => ({ ...(values ? { values } : {}), ...more });
const project = (trials, trash) => ({ samples: [{ steps: trials }], ...(trash ? { trash } : {}) });
const NONE = project([]);

test('F3: text is kept exactly as typed, and 0 is a value', () => {
  for (const text of ['12', '12,5', '12.5', '-3', '0', '<0,5', 'không đo', ' 7 ']) {
    const t = {};
    assert.equal(setFieldValue(t, 'a', text), true);
    assert.equal(fieldValue(JSON.parse(JSON.stringify(t)), 'a'), text);
    assert.equal(hasFieldValue(t, 'a'), true, text);
  }
});

test('F4: clearing the text removes the key; the last one removes `values` too', () => {
  const t = trial({ a: { v: '1' }, b: { v: '2' } });
  setFieldValue(t, 'a', '');
  assert.deepEqual(t, { values: { b: { v: '2' } } });
  setFieldValue(t, 'b', '  ');
  assert.deepEqual(t, {});
  setFieldValue(t, 'b', '');
  assert.deepEqual(t, {}, 'clearing an empty cell adds nothing');
});

test('F2: reading data without fields adds no key', () => {
  const s = { id: 's' }, t = {}, p = project([t]);
  assert.deepEqual(fieldColumns([s]), []);
  assert.equal(cloneFields(s, newId), undefined);
  assert.deepEqual(copyToSteps([{ id: 'x' }], [s], newId), { ok: true, added: 0, skipped: 0 });
  assert.equal(countValues(p, 'a'), 0);
  assert.deepEqual(carryValues(t, s, s), { values: undefined, dropped: 0 });
  assert.deepEqual([s, p], [{ id: 's' }, { samples: [{ steps: [{}] }] }]);
});

test('F5: a rename keeps the id and every value', () => {
  const s = step('s', field('a', 'Điện áp', 'V')), t = trial({ a: { v: '12' } });
  assert.equal(editField(project([t]), s, 'a', { name: ' Hiệu   điện thế ', unit: 'V' }), null);
  assert.deepEqual(s.fields, [field('a', 'Hiệu điện thế', 'V')]);
  assert.equal(fieldValue(t, 'a'), '12');
  assert.equal(fieldColumns([s])[0].name, 'Hiệu điện thế');
});

test('F6: empty and repeated names are refused, hidden fields included, and nothing changes', () => {
  const s = step('s', field('a', 'Điện áp', 'V'), field('b', 'Độ nhớt', 'cP', true));
  const before = structuredClone(s);
  assert.equal(addField(s, { name: '  ', unit: '' }, newId), 'name-empty');
  assert.equal(addField(s, { name: ' ĐIỆN  áp', unit: 'kV' }, newId), 'name-taken');
  assert.equal(addField(s, { name: 'Điện áp'.normalize('NFD'), unit: '' }, newId), 'name-taken');
  assert.equal(addField(s, { name: 'độ nhớt', unit: '' }, newId), 'name-taken');
  assert.equal(editField(NONE, s, 'a', { name: 'Độ nhớt', unit: 'V' }), 'name-taken');
  assert.equal(editField(NONE, s, 'zz', { name: 'X', unit: '' }), 'missing');
  assert.deepEqual(s, before);
  assert.equal(editField(NONE, s, 'a', { name: 'điện áp', unit: 'V' }), null, 'a field may change its own case');
});

test('F7: the unit is locked while a value exists', () => {
  const s = step('s', field('a', 'Điện áp', 'V')), t = trial({ a: { v: '12' } }), p = project([t]);
  assert.equal(editField(p, s, 'a', { name: 'Điện áp', unit: 'kV' }), 'unit-locked');
  assert.equal(s.fields[0].unit, 'V');
  setFieldValue(t, 'a', '');
  assert.equal(editField(p, s, 'a', { name: 'Điện áp', unit: 'kV' }), null);
  assert.equal(s.fields[0].unit, 'kV');
});

test('F9: a field is not deleted while a value is left anywhere', () => {
  const held = trial({ a: { v: '0' } });
  const places = {
    'visible trial': project([held]),
    'sample taken off the step': project([{ ...held, skip: true }]),
    'sample in the trash': project([], [{ kind: 'sample', item: { steps: [{}, held] } }]),
    'trial of a trashed step': project([], [{ kind: 'pstep', item: {}, perSample: [{ sampleId: 'x', step: held }] }]),
  };
  for (const [name, p] of Object.entries(places)) {
    const s = step('s', field('a', 'Điện áp', 'V'));
    assert.equal(countValues(p, 'a'), 1, name);
    assert.equal(removeField(p, s, 'a'), 'in-use', name);
    assert.equal(s.fields.length, 1, name);
  }
  const s = step('s', field('a', 'Điện áp', 'V'), field('b', 'pH'));
  const p = project([trial({ b: { v: '7' } }), null], [{ kind: 'procedure', item: { steps: [] } }, { kind: 'flow', item: {} }]);
  assert.equal(removeField(p, s, 'a'), null);
  assert.deepEqual(s.fields, [field('b', 'pH')]);
  assert.equal(removeField(NONE, s, 'b'), null);
  assert.deepEqual(s, { id: 's' }, 'no empty list is left behind');
});

test('F12: a value whose field is gone makes no column and is kept', () => {
  const s = step('s', field('a', 'pH')), t = trial({ gone: { v: '5' } });
  assert.deepEqual(fieldColumns([s]).map(c => c.name), ['pH']);
  setFieldValue(t, 'a', '7');
  setFieldValue(t, 'a', '');
  assert.deepEqual(t.values, { gone: { v: '5' } });
});

test('F15: limits are accepted exactly and refused one over', () => {
  const s = { id: 's' };
  assert.equal(addField(s, { name: 'x'.repeat(61), unit: '' }, newId), 'name-long');
  assert.equal(addField(s, { name: 'x', unit: 'u'.repeat(21) }, newId), 'unit-long');
  assert.deepEqual(s, { id: 's' });
  assert.equal(addField(s, { name: 'x'.repeat(60), unit: 'u'.repeat(20) }, newId), null);
  while (s.fields.length < FIELDS_MAX) assert.equal(addField(s, { name: 'f' + s.fields.length, unit: '' }, newId), null);
  s.fields[0].hidden = true;
  assert.equal(addField(s, { name: 'one more', unit: '' }, newId), 'full', 'hidden fields count');
  assert.equal(s.fields.length, 20);
  const t = {};
  assert.equal(setFieldValue(t, 'a', '1'.repeat(41)), false);
  assert.deepEqual(t, {});
  assert.equal(setFieldValue(t, 'a', '1'.repeat(40)), true);
});

test('F16: same name and unit share a column; another unit is another column; order follows the steps', () => {
  const s1 = step('s1', field('a', 'Điện áp', 'V'), field('b', 'pH'), field('h', 'Ẩn', '', true));
  const s2 = step('s2', field('c', 'Độ nhớt', 'cP'), field('d', 'điện  áp', 'V'), field('e', 'Điện áp', 'kV'));
  const cols = fieldColumns([s1, s2]);
  assert.deepEqual(cols.map(c => [c.name, c.unit]), [['Điện áp', 'V'], ['pH', ''], ['Độ nhớt', 'cP'], ['Điện áp', 'kV']]);
  assert.deepEqual([...cols[0].fields], [['s1', 'a'], ['s2', 'd']]);
  assert.equal(new Set(cols.map(c => c.key)).size, 4);
  assert.equal(sameUnit('\u00b5M', '\u03bcM'), true);
  assert.equal(sameUnit('mM', 'MM'), false);
});

test('F16: two equal names in one step, as the server allows, stay in two columns', () => {
  const s = step('s', field('a', 'pH'), field('b', 'ph'));
  assert.deepEqual(fieldColumns([s, step('t', field('c', 'pH'))]).map(c => [...c.fields.values()]), [['a', 'c'], ['b']]);
});

test('F17: a step without the field is not in the column; a closed step takes only its own columns away', () => {
  const s1 = step('s1', field('a', 'Điện áp', 'V'), field('b', 'pH')), s2 = step('s2', field('c', 'Điện áp', 'V'));
  const cols = fieldColumns([s1, s2]);
  assert.equal(cols[1].fields.has('s2'), false);
  assert.deepEqual(fieldColumns([s2]).map(c => [c.name, [...c.fields]]), [['Điện áp', [['s2', 'c']]]]);
});

test('F20: copying takes active fields only, skips repeated names, and leaves the source alone', () => {
  const from = step('s1', field('a', 'Điện áp', 'V'), field('b', 'pH'), field('h', 'Dòng', 'A', true));
  const to = step('s2', field('x', 'PH', 'x', true)), before = structuredClone(from);
  assert.deepEqual(copyToSteps([from], [to], newId), { ok: true, added: 1, skipped: 1 });
  assert.deepEqual(to.fields.map(f => [f.name, f.unit]), [['PH', 'x'], ['Điện áp', 'V']]);
  assert.notEqual(to.fields[1].id, 'a');
  to.fields[1].name = 'Khác';
  assert.deepEqual(from, before);
});

test('F20: a copy that would pass 20 fields copies nothing; exactly 20 is fine', () => {
  const many = k => Array.from({ length: k }, (_, i) => field('m' + i, 'm' + i));
  const from = step('s1', field('a', 'A'), field('b', 'B'));
  const full = step('s2', ...many(19)), before = structuredClone(full);
  assert.deepEqual(copyToSteps([from], [full], newId), { ok: false });
  assert.deepEqual(full, before);
  assert.deepEqual(copyToSteps([from], [step('s3', ...many(18))], newId), { ok: true, added: 2, skipped: 0 });
});

test('F21: a cloned step has every field, hidden ones too, with new ids', () => {
  const s = step('s', field('a', 'pH'), field('b', 'Dòng', 'A', true)), before = structuredClone(s);
  const copy = cloneFields(s, newId);
  assert.deepEqual(copy.map(({ id, ...rest }) => rest), before.fields.map(({ id, ...rest }) => rest));
  assert.equal(new Set([...copy, ...s.fields].map(f => f.id)).size, 4);
  copy[0].name = 'Khác';
  assert.deepEqual(s, before);
});

test('F29: numbers read a comma or a dot; other text is not a number', () => {
  assert.deepEqual(['12,5', '12.5', '-3', '0', ' 7 '].map(fieldNumber), [12.5, 12.5, -3, 0, 7]);
  for (const text of ['<0,5', 'không đo', '1.234,5', '12 V', '', '-', '1e5']) assert.equal(fieldNumber(text), null, text);
});

test('F35: pasted values follow the name and unit; the rest are counted', () => {
  const from = step('s1', field('a', 'Điện áp', 'V'), field('b', 'pH'), field('c', 'Dòng', 'A'));
  const to = step('s2', field('x', 'Dòng', 'mA'), field('y', 'điện áp', 'V'));
  const t = trial({ a: { v: '12,5' }, b: { v: '7' }, c: { v: '3' }, gone: { v: '1' } }), before = structuredClone(t);
  assert.deepEqual(carryValues(t, from, to), { values: { y: { v: '12,5' } }, dropped: 3 });
  assert.deepEqual(t, before);
  assert.deepEqual(carryValues(t, from, { id: 'none' }), { values: undefined, dropped: 4 });
});

test('F45: ids that are JavaScript names do no harm', () => {
  assert.equal(isFieldId('__proto__'), false);
  for (const bad of ['', 'a b', 'a.b', 'x'.repeat(65), 5, null]) assert.equal(isFieldId(bad), false);
  const t = {};
  assert.equal(setFieldValue(t, '__proto__', '1'), false);
  assert.deepEqual(t, {});
  for (const t of [{}, trial({ a: { v: '1' } })]) assert.equal(hasFieldValue(t, 'constructor'), false);
  const s = step('s', field('constructor', 'pH')), p = project([trial({ a: { v: '1' } })]);
  assert.equal(fieldColumns([s])[0].fields.get('s'), 'constructor');
  assert.equal(countValues(p, 'constructor'), 0);
  setFieldValue(t, 'constructor', '7');
  assert.equal(fieldValue(t, 'constructor'), '7');
  assert.equal(removeField(p, s, 'constructor'), null);
});

// Server checks (F43 to F45), in every place that can hold fields or values.
import { validateWorkspace } from '../dist-server/server/workspace-validate.js';
import { badFields, badValues, fieldPlaces, goodFields, goodValues, valuePlaces } from './helpers/bad-step-fields.mjs';

test('F43 F44 F45 the server accepts good fields and values and refuses malformed ones, Trash included', () => {
  const inside = (part) => validateWorkspace({ projects: [{ id: 'r', children: [{ id: 'p1', ...part }] }], charts: [] }).ok;
  for (const [places, good, bad] of [[fieldPlaces, goodFields, badFields], [valuePlaces, goodValues, badValues]])
    for (const [place, put] of Object.entries(places)) {
      for (const [name, x] of good) assert.equal(inside(put(x)), true, `${place}: ${name}`);
      for (const [name, x] of bad) assert.equal(inside(put(x)), false, `${place}: ${name}`);
    }
});

test('F7: reorder counts active fields only; a hidden field keeps its place', () => {
  const s = step('s', field('a', 'A'), field('h', 'H', '', true), field('b', 'B'), field('c', 'C'));
  const ids = () => s.fields.map((f) => f.id).join('');
  assert.equal(moveInSteps([s], 'c', 0), true);
  assert.equal(ids(), 'chab');
  assert.equal(moveInSteps([s], 'c', 2), true);
  assert.equal(ids(), 'ahbc');
  for (const [id, to] of [['a', 0], ['a', -1], ['c', 3], ['h', 0], ['zz', 1]])
    assert.equal(moveInSteps([s], id, to), false, `${id} to ${to}`);
  assert.equal(ids(), 'ahbc');
});

test('F8: hide and show keep the field, its place and its values', () => {
  const s = step('s', field('a', 'A'), field('b', 'B')), t = trial({ a: { v: '1' } });
  const before = structuredClone(s);
  assert.equal(setFieldHidden(s, 'a', true), null);
  assert.deepEqual(fieldColumns([s]).map((c) => c.name), ['B']);
  assert.equal(countValues(project([t]), 'a'), 1);
  assert.equal(setFieldHidden(s, 'a', false), null);
  assert.deepEqual(s, before);
  assert.equal(setFieldHidden(s, 'zz', true), 'missing');
});

/* ---------- one field on every step (D-88) ---------- */

const names = (s) => (s.fields || []).map((f) => f.name + (f.hidden ? '*' : '')).join();

test('D-88: add, rename, hide and delete reach every step, and no cell is gray', () => {
  const steps = [{ id: 's1' }, { id: 's2' }, { id: 's3' }];
  assert.equal(addToSteps(steps, { name: 'pH', unit: '' }, newId), null);
  assert.deepEqual(fieldColumns(steps).map((c) => c.fields.size), [3]);
  assert.equal(new Set(steps.map((s) => s.fields[0].id)).size, 3, 'each step has its own id');
  const id = sharedFields(steps)[0].id;
  assert.equal(editInSteps(NONE, steps, id, { name: 'Độ pH', unit: 'x' }), null);
  assert.deepEqual(steps.map((s) => [s.fields[0].name, s.fields[0].unit]), Array(3).fill(['Độ pH', 'x']));
  assert.equal(hideInSteps(steps, id, true), null);
  assert.equal(sharedFields(steps)[0].shown, 0);
  assert.deepEqual(fieldColumns(steps), []);
  assert.equal(removeFromSteps(NONE, steps, id), null);
  assert.deepEqual(steps, [{ id: 's1' }, { id: 's2' }, { id: 's3' }]);
});

test('D-88: a value in one step locks the unit and the delete for all; an error changes no step', () => {
  const steps = [step('s1', field('a', 'pH')), step('s2', field('b', 'pH'), field('c', 'Dòng', 'A'))];
  const p = project([trial({ b: { v: '7' } })]), before = structuredClone(steps);
  assert.equal(countShared(p, sharedFields(steps)[0]), 1);
  assert.equal(editInSteps(p, steps, 'a', { name: 'pH', unit: 'x' }), 'unit-locked');
  assert.equal(editInSteps(p, steps, 'a', { name: 'Dòng', unit: '' }), 'name-taken');
  assert.equal(removeFromSteps(p, steps, 'a'), 'in-use');
  assert.equal(addToSteps(steps, { name: 'dòng', unit: '' }, newId), 'name-taken');
  assert.equal(editInSteps(p, steps, 'zz', { name: 'X', unit: '' }), 'missing');
  const full = [step('f'), step('g', ...Array.from({ length: 20 }, (_, i) => field('g' + i, 'g' + i)))];
  assert.equal(addToSteps(full, { name: 'X', unit: '' }, newId), 'full');
  assert.deepEqual([steps, full[0].fields], [before, []]);
});

test('D-88: spreading fills the gaps, keeps ids and order, and skips a clash or a full step', () => {
  const steps = [step('s1', field('a', 'A'), field('b', 'B')), step('s2', field('c', 'B'), field('h', 'C', '', true)), step('s3', field('d', 'C'))];
  assert.deepEqual(sharedFields(steps).map((f) => [f.name, f.shown]), [['A', 1], ['B', 2], ['C', 1]]);
  assert.deepEqual(spreadFields(steps, newId), { added: 3, skipped: 0 });
  assert.deepEqual(steps.map(names), ['A,B,C', 'A,B,C', 'A,B,C']);
  assert.deepEqual([steps[1].fields[1].id, steps[1].fields[2].id, steps[2].fields[2].id], ['c', 'h', 'd']);
  assert.deepEqual(spreadFields(steps, newId), { added: 0, skipped: 0 });
  const clash = [step('s1', field('a', 'A', 'V')), step('s2', field('b', 'A', 'kV'))], before = structuredClone(clash);
  assert.deepEqual(spreadFields(clash, newId), { added: 0, skipped: 2 });
  assert.deepEqual(clash, before);
});

test('D-88: reorder reaches every step; an order the steps cannot show is refused', () => {
  const steps = [step('s1', field('a', 'A'), field('b', 'B')), step('s2', field('c', 'A'), field('h', 'H', '', true), field('d', 'B')), { id: 's3' }];
  assert.equal(moveInSteps(steps, 'b', 0), true);
  assert.deepEqual(steps.map(names), ['B,A', 'B,H*,A', '']);
  assert.equal('fields' in steps[2], false);
  const apart = [step('s1', field('a', 'A')), step('s2', field('b', 'B'))], before = structuredClone(apart);
  assert.equal(moveInSteps(apart, 'b', 0), false);
  assert.deepEqual(apart, before);
});

test('D-88: a new step gets the fields every step shows', () => {
  const steps = [step('s1', field('a', 'A', 'V'), field('b', 'B')), step('s2', field('c', 'A', 'V'), field('h', 'B', '', true))];
  assert.deepEqual(fieldsForNewStep(steps, () => 'n'), [{ id: 'n', name: 'A', unit: 'V' }]);
  assert.equal(fieldsForNewStep([], newId), undefined);
  assert.equal(fieldsForNewStep([{ id: 'x' }], newId), undefined);
});

test('D-88: a copy from another procedure reaches every step or none', () => {
  const from = [step('f1', field('a', 'A'), field('h', 'H', '', true)), step('f2', field('b', 'B'))];
  const to = [step('t1', field('x', 'b')), { id: 't2' }];
  assert.deepEqual(copyToSteps(from, to, newId), { ok: true, added: 1, skipped: 1 });
  assert.deepEqual(to.map(names), ['b,A', 'A']);
});
