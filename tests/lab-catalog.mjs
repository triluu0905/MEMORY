// Suggestions and analysis types from the lab's catalog (specs/lab-catalog). C and D numbers are rows of ACCEPTANCE.md.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILT_IN_TYPES,
  filterTypes,
  isTypeName,
  reportHeadBlock,
  reportHeader,
  selectableTypes,
  suggestFields,
  typeAttr,
} from '../dist-server/src/lib/lab-catalog.js';
import { FIELDS_MAX, addField, editField } from '../dist-server/src/lib/step-fields.js';

const item = (id, name, unit = '') => ({ id, name, unit });
const CATALOG = [
  item('c1', 'Điện áp', 'V'),
  item('c2', 'Mật độ dòng', 'mA/cm²'),
  item('c3', 'Điện áp', 'mV'),
];
const ids = (step) => suggestFields(step, CATALOG).map((x) => x.id);

test('C1: a picked suggestion becomes a new field with that name and unit, with no link back', () => {
  const step = { id: 's' };
  const picked = { ...CATALOG[0] };
  assert.equal(
    addField(step, picked, () => 'f1'),
    null,
  );
  assert.deepEqual(step.fields, [{ id: 'f1', name: 'Điện áp', unit: 'V' }]);
  picked.name = 'Điện thế';
  assert.equal(step.fields[0].name, 'Điện áp');
});

test('C2: a name the step already has is not suggested, hidden or not, whatever the unit or letter case', () => {
  assert.deepEqual(ids({ id: 's' }), ['c1', 'c2', 'c3']);
  assert.deepEqual(ids({ id: 's', fields: [{ id: 'a', name: ' điện  ÁP ', unit: '' }] }), ['c2']);
  assert.deepEqual(
    ids({ id: 's', fields: [{ id: 'a', name: 'Mật độ dòng', unit: 'A', hidden: true }] }),
    ['c1', 'c3'],
  );
});

test('C2: a field renamed by hand frees the catalog name again', () => {
  const step = { id: 's', fields: [{ id: 'a', name: 'Điện áp', unit: 'V' }] };
  assert.equal(editField({ samples: [] }, step, 'a', { name: 'Thế', unit: 'V' }), null);
  assert.deepEqual(ids(step), ['c1', 'c2', 'c3']);
});

test('C3: a full step refuses a picked suggestion', () => {
  const fields = Array.from({ length: FIELDS_MAX }, (_, i) => ({
    id: 'f' + i,
    name: 'x' + i,
    unit: '',
  }));
  const step = { id: 's', fields };
  assert.equal(
    addField(step, CATALOG[0], () => 'new'),
    'full',
  );
  assert.equal(step.fields.length, FIELDS_MAX);
});

const lab = {
  types: [
    { id: 't1', name: 'HPLC' },
    { id: 't2', name: 'AFM' },
  ],
  hiddenBuiltIns: ['XRD', 'SEM'],
};

test('D1: the list to pick from is the shown built-ins, then the lab types, then "Khác"', () => {
  assert.deepEqual(selectableTypes(lab), [
    'FTIR',
    'TEM',
    'EDX',
    'Raman',
    'UV-Vis',
    'TGA',
    'BET',
    'HPLC',
    'AFM',
    'Khác',
  ]);
  assert.deepEqual(selectableTypes({ types: [], hiddenBuiltIns: [] }), [...BUILT_IN_TYPES]);
});

test('D2: a result keeps a hidden or deleted type in its own list and in the filter bar', () => {
  assert.ok(selectableTypes(lab, 'XRD').includes('XRD'));
  assert.ok(selectableTypes(lab, 'NMR').includes('NMR'));
  assert.equal(selectableTypes(lab, 'XRD').at(-1), 'Khác');
  assert.equal(selectableTypes(lab, 'HPLC').filter((t) => t === 'HPLC').length, 1);
  assert.equal(selectableTypes(lab, 'Khác').filter((t) => t === 'Khác').length, 1);
  assert.deepEqual(filterTypes(['Khác', 'NMR', 'XRD', 'AFM', 'XRD']), [
    'XRD',
    'AFM',
    'NMR',
    'Khác',
  ]);
});

test('D5, D6: a name a person typed is marked so it is shown as text and never translated', () => {
  const odd = '"><img src=x onerror=alert(1)>';
  assert.ok(isTypeName(odd));
  assert.ok(selectableTypes({ types: [{ id: 't', name: odd }], hiddenBuiltIns: [] }).includes(odd));
  assert.equal(typeAttr(odd), ' translate="no"');
  assert.equal(typeAttr('Khác', 'Other'), ' translate="no"');
  assert.equal(typeAttr('Khác'), '');
  assert.equal(typeAttr('XRD'), '');
});

test('D4: a type name is 1 to 30 characters of text without control characters', () => {
  assert.ok(isTypeName('  H  '));
  assert.ok(isTypeName('x'.repeat(30)));
  for (const bad of [
    '',
    '   ',
    'x'.repeat(31),
    'a\u0000b',
    'a\nb',
    'a\u007fb',
    3,
    null,
    undefined,
    ['XRD'],
  ])
    assert.equal(isTypeName(bad), false, JSON.stringify(bad));
});

const LAB = { name: 'Phòng thí nghiệm Vật liệu', parent: 'Đại học Mẫu', address: '12 đường Ví Dụ' };

test('E1: a filled lab name gives the report the lab’s three texts, as typed text', () => {
  const head = reportHeader(LAB, 'LAB-07');
  assert.deepEqual(head, { ...LAB, own: true });
  assert.equal(
    reportHeadBlock(head, true),
    '<small translate="no">Đại học Mẫu</small><b translate="no">Phòng thí nghiệm Vật liệu</b>' +
      '<small translate="no">12 đường Ví Dụ</small><small>Báo cáo dự án</small>',
  );
  const bare = reportHeader({ ...LAB, parent: '', address: '' }, 'LAB-07');
  assert.equal(
    reportHeadBlock(bare, true),
    '<b translate="no">Phòng thí nghiệm Vật liệu</b><small>Báo cáo dự án</small>',
  );
});

test('E2: without a lab name the output is the exporter’s lab code alone, as before', () => {
  for (const lab of [null, undefined, { ...LAB, name: '' }, { ...LAB, name: '  ' }]) {
    const head = reportHeader(lab, 'LAB-07');
    assert.deepEqual(head, { name: 'LAB-07', parent: '', address: '', own: false });
    assert.equal(reportHeadBlock(head, true), '<b>LAB-07</b><small>Báo cáo dự án</small>');
  }
  assert.equal(reportHeadBlock(reportHeader(null, undefined), true), '<b>Báo cáo dự án</b>');
});

test('E3: unticking the lab hides the parent unit, the name and the address', () => {
  assert.equal(reportHeadBlock(reportHeader(LAB, 'LAB-07'), false), '<b>Báo cáo dự án</b>');
});

test('E5: HTML in the three texts is shown as text', () => {
  const x = '<img src=x>';
  const html = reportHeadBlock(reportHeader({ name: x, parent: x, address: x }, ''), true);
  assert.equal(html.includes('<img'), false);
  assert.equal(html.split('&lt;img src=x&gt;').length, 4);
});
