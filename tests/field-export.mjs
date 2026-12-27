// Step fields in Output and exported files, and CSV cells that no spreadsheet runs (specs/step-fields F30, F31, F42).
import assert from 'node:assert/strict';
import test from 'node:test';
import { csvCell, csvText, fieldExport, fieldLines, fieldLinesHtml, numberOrText, trialStepOf } from '../dist-server/src/lib/field-export.js';

const field = (id, name, unit = '', extra = {}) => ({ id, name, unit, ...extra });
const step = (id, fields) => ({ id, title: '', ...(fields ? { fields } : {}) });
const project = (...steps) => ({ processes: [{ id: 'pr', steps }] });
const values = o => ({ values: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { v }])) });

test('F30 lines give name, value and unit; hidden, empty and unknown fields stay out', () => {
  const s = step('s1', [field('a', 'Điện áp', 'V'), field('b', 'pH cuối'), field('c', 'Ẩn', 'g', { hidden: true }), field('d', 'Trống')]);
  assert.deepEqual(fieldLines(s, values({ a: '12,5', b: '0', c: '9', d: ' ', gone: '1' })), ['Điện áp: 12,5 V', 'pH cuối: 0']);
  assert.deepEqual(fieldLines(s, {}), []);
  assert.deepEqual(fieldLines(undefined, values({ a: '1' })), []);
});

test('F36 on the page each line is marked as text English must not change, and is escaped', () => {
  const esc = t => t.replace(/</g, '&lt;');
  const s = step('s1', [field('a', 'Nồng độ muối', 'ngày'), field('b', '<b>')]);
  assert.deepEqual(fieldLinesHtml(s, values({ a: '5', b: '1' }), esc),
    ['<span translate="no">Nồng độ muối: 5 ngày</span>', '<span translate="no">&lt;b>: 1</span>']);
});

test('F31 one column per field over all steps; same name and unit share it; hidden fields have none', () => {
  const p = project(
    step('s1', [field('a', 'Điện áp', 'V'), field('x', 'Cũ', '', { hidden: true })]),
    step('s2'),
    step('s3', [field('b', 'Khối lượng', 'g'), field('c', 'điện áp', 'V')]),
  );
  const out = fieldExport([p]);
  assert.deepEqual(out.heads, ['Điện áp (V)', 'Khối lượng (g)']);
  assert.deepEqual(out.texts(p.processes[0].steps[2], values({ b: '2', c: '-3' })), ['-3', '2']);
  assert.deepEqual(out.texts(p.processes[0].steps[1], values({ a: '1' })), ['', '']);
  assert.deepEqual(out.has(p.processes[0].steps[0]), [true, false]);
  assert.deepEqual(out.has(undefined), [false, false]);
});

test('F31 a project with no field adds no column', () => {
  const p = project(step('s1'), step('s2', [field('a', 'Ẩn', '', { hidden: true })]));
  const out = fieldExport([p]);
  assert.deepEqual([out.heads, out.texts(p.processes[0].steps[1], values({ a: '1' }))], [[], []]);
  assert.deepEqual(fieldExport([]).heads, []);
});

test('the step of a trial comes from the procedure of its sample', () => {
  const p = project(step('s1'), step('s2'));
  assert.equal(trialStepOf(p, { processId: 'pr' }, 1).id, 's2');
  assert.equal(trialStepOf(p, { processId: 'pr' }, 5), undefined);
  assert.equal(trialStepOf(p, { processId: 'other' }, 0), undefined);
});

test('F31 workbook cells: only a whole number becomes a number', () => {
  assert.deepEqual(['12,5', '12.5', '-3', '0', '12 lần', '2-3', '=1+1', ''].map(numberOrText), [12.5, 12.5, -3, 0, '12 lần', '2-3', '=1+1', '']);
});

test('F42 text that a spreadsheet would run gets an apostrophe', () => {
  for (const s of ['=1+1', '+1+1', '@SUM(A1)', '\t=1+1', '-1+1', '-3 g', '=HYPERLINK("http://x","y")'])
    assert.match(csvCell(s), /^"?'/, JSON.stringify(s));
  assert.equal(csvCell('=A1,"b"'), '"\'=A1,""b"""');
  assert.equal(csvCell('\r=1+1'), '"\'\r=1+1"');
});

test('F42 numbers and ordinary text stay as they were', () => {
  for (const s of ['-3', '-3,5', '-0.5', '-', '12', 'NaOH = 2', 'a@b', '– ghi chú', '']) assert.equal(csvCell(s), /[,;]/.test(s) ? `"${s}"` : s);
  assert.equal(csvCell(-1e-7), '-1e-7');
  assert.equal(csvCell(null), '');
  assert.equal(csvText([['a', 'b;c'], [1, 'x"y']]), 'a,"b;c"\n1,"x""y"');
});
