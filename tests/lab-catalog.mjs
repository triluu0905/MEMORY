// Field suggestions from the lab's catalog (specs/lab-catalog). C numbers are rows of ACCEPTANCE.md.
import assert from 'node:assert/strict';
import test from 'node:test';
import { suggestFields } from '../dist-server/src/lib/lab-catalog.js';
import { FIELDS_MAX, addField, editField } from '../dist-server/src/lib/step-fields.js';

const item = (id, name, unit = '') => ({ id, name, unit });
const CATALOG = [item('c1', 'Điện áp', 'V'), item('c2', 'Mật độ dòng', 'mA/cm²'), item('c3', 'Điện áp', 'mV')];
const ids = (step) => suggestFields(step, CATALOG).map((x) => x.id);

test('C1: a picked suggestion becomes a new field with that name and unit, with no link back', () => {
  const step = { id: 's' };
  const picked = { ...CATALOG[0] };
  assert.equal(addField(step, picked, () => 'f1'), null);
  assert.deepEqual(step.fields, [{ id: 'f1', name: 'Điện áp', unit: 'V' }]);
  picked.name = 'Điện thế';
  assert.equal(step.fields[0].name, 'Điện áp');
});

test('C2: a name the step already has is not suggested, hidden or not, whatever the unit or letter case', () => {
  assert.deepEqual(ids({ id: 's' }), ['c1', 'c2', 'c3']);
  assert.deepEqual(ids({ id: 's', fields: [{ id: 'a', name: ' điện  ÁP ', unit: '' }] }), ['c2']);
  assert.deepEqual(ids({ id: 's', fields: [{ id: 'a', name: 'Mật độ dòng', unit: 'A', hidden: true }] }), ['c1', 'c3']);
});

test('C2: a field renamed by hand frees the catalog name again', () => {
  const step = { id: 's', fields: [{ id: 'a', name: 'Điện áp', unit: 'V' }] };
  assert.equal(editField({ samples: [] }, step, 'a', { name: 'Thế', unit: 'V' }), null);
  assert.deepEqual(ids(step), ['c1', 'c2', 'c3']);
});

test('C3: a full step refuses a picked suggestion', () => {
  const fields = Array.from({ length: FIELDS_MAX }, (_, i) => ({ id: 'f' + i, name: 'x' + i, unit: '' }));
  const step = { id: 's', fields };
  assert.equal(addField(step, CATALOG[0], () => 'new'), 'full');
  assert.equal(step.fields.length, FIELDS_MAX);
});
