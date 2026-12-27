import assert from 'node:assert/strict';
import test from 'node:test';
import { diffSamples } from '../dist-server/server/sample-history.js';

test('sample history records meaningful edits and ignores display timestamps', () => {
  const sample = { id: 's1', code: 'B1', steps: [{ id: 'st1', date: '2026-11-24', procText: 'Mix', chems: [], cond: {}, res: {}, images: [], note: '', upd: 100 }] };
  const workspace = samples => ({ projects: [{ id: 'p1', children: [], samples }], charts: [] });
  assert.equal(diffSamples(workspace([sample]), workspace([{ ...sample, steps: [{ ...sample.steps[0], upd: 200 }] }])).length, 0);
  const updated = { ...sample, steps: [{ ...sample.steps[0], procText: 'Mix and heat', chems: [{ id: 'c1', name: 'NaCl', amount: '2', unit: 'g' }] }] };
  const changes = diffSamples(workspace([sample]), workspace([updated]));
  assert.equal(changes.length, 1);
  assert.equal(changes[0].type, 'edited');
  assert.deepEqual(changes[0].changes.find(change => change.field === 'Bước 1 · Quy trình'),
    { field: 'Bước 1 · Quy trình', before: 'Mix', after: 'Mix and heat' });
  assert.deepEqual(changes[0].changes.find(change => change.field === 'Bước 1 · Hóa chất 1 · Định lượng'),
    { field: 'Bước 1 · Hóa chất 1 · Định lượng', before: '', after: '2 g' });
  assert.equal(diffSamples(workspace([]), workspace([sample]))[0].type, 'created');
  assert.equal(diffSamples(workspace([sample]), workspace([]))[0].type, 'deleted');
});

test('sample history records per-trial completion and ignores the done timestamp value', () => {
  const sample = { id: 's1', code: 'B1', steps: [{ id: 'st1', procText: 'Mix', chems: [], cond: {}, res: {}, images: [], note: '' }] };
  const workspace = samples => ({ projects: [{ id: 'p1', children: [], samples }], charts: [] });
  const done = { ...sample, steps: [{ ...sample.steps[0], done: 1000 }] };
  const changes = diffSamples(workspace([sample]), workspace([done]));
  assert.deepEqual(changes[0].changes, [{ field: 'Bước 1 · Hoàn thành', before: '', after: 'Có' }]);
  assert.equal(diffSamples(workspace([done]), workspace([{ ...sample, steps: [{ ...sample.steps[0], done: 2000 }] }])).length, 0);
});

// specs/step-fields R19: the user's own fields are compared by id, never by label.
const field = (id, name, unit = '') => ({ id, name, unit });
const own = (fields, values, extra = {}) => ({ projects: [{ id: 'p1', children: [], processes: [{ id: 'pr1', steps: [{ id: 'ps1', fields }] }],
  samples: [{ id: 's1', code: 'B1', steps: [{ id: 'st1', procText: 'Mix', values }] }], ...extra }], charts: [] });
const only = (before, after) => { const changes = diffSamples(before, after); return changes.length ? changes[0].changes : []; };

test('F14 a field value is recorded with its name, unit, old and new text', () => {
  const fields = [field('fa', 'Độ đục', 'NTU'), field('fb', 'Ghi chú')];
  assert.deepEqual(only(own(fields, { fa: { v: '12' } }), own(fields, { fa: { v: '12,5' }, fb: { v: '0' } })), [
    { field: 'Bước 1 · Trường riêng · Độ đục', before: '12 NTU', after: '12,5 NTU' },
    { field: 'Bước 1 · Trường riêng · Ghi chú', before: '', after: '0' }]);
  assert.deepEqual(only(own(fields, { fa: { v: '12' } }), own(fields, {})), [{ field: 'Bước 1 · Trường riêng · Độ đục', before: '12 NTU', after: '' }]);
});

test('F14 renaming, reordering, hiding or adding a field alone gives no sample history', () => {
  const values = { fa: { v: '12' }, fb: { v: '3' } };
  const before = own([field('fa', 'Độ đục', 'NTU'), field('fb', 'Màu')], values);
  assert.deepEqual(only(before, own([field('fb', 'Màu'), field('fa', 'Độ đục mới', 'FNU')], values)), []);
  assert.deepEqual(only(before, own([field('fa', 'Độ đục', 'NTU'), { ...field('fb', 'Màu'), hidden: true }, field('fc', 'Mùi')], values)), []);
  // A value changed in the same save shows the newest name.
  assert.equal(only(before, own([field('fa', 'Tên mới')], { fa: { v: '13' }, fb: { v: '3' } }))[0].field, 'Bước 1 · Trường riêng · Tên mới');
});

test('F14 two fields with one name, a built-in name, a lost field and a JS name all stay apart', () => {
  const same = [field('fa', 'pH'), field('fb', 'pH')];
  assert.equal(only(own(same, {}), own(same, { fa: { v: '1' }, fb: { v: '2' } })).length, 2);
  assert.deepEqual(only(own([], {}), own([], { gone: { v: '1' }, constructor: { v: '2' } })).map(c => [c.field, c.after]),
    [['Bước 1 · Trường riêng · gone', '1'], ['Bước 1 · Trường riêng · constructor', '2']]);
  // A field deleted in the same save still has its old name.
  assert.equal(only(own([field('fa', 'Độ đục')], { fa: { v: '1' } }), own([], {}))[0].field, 'Bước 1 · Trường riêng · Độ đục');
});
