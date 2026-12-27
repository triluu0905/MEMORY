// "By sample" view (specs/sample-view, S2 to S6): grouping, columns, units and average.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleView } from '../dist-server/src/lib/sample-view.js';

const COND = [{ key: 'temp', label: 'Nhiệt độ', unit: '°C' }];
let n = 0;
const chem = (name, amount, unit = 'g') => ({ id: 'c' + ++n, name, amount, unit });
const trial = (o = {}) => ({ id: 't' + ++n, procText: '', procFile: null, chems: [], cond: {}, res: {}, images: [], note: '', done: 1, ...o });
const sample = (code, steps) => ({ id: code, code, processId: 'p', date: '2026-10-13', steps });

const aspirin = () => {
  const run = (code, start, m1, yld, done = 1) =>
    sample(code, [
      trial({ chems: [chem('Acid salicylic', start), chem('H₂SO₄', '0,1', 'mL'), chem('Dung môi', '4', 'mL')] }),
      trial({ chems: [chem('dung môi', '4', 'mL'), chem('H₃PO₄', '0,2', 'mL')], date: '2026-10-14' }),
      trial({ chems: [chem('Dung môi', '4', 'mL')], res: { m1: { v: m1, u: 'g' }, yield: yld }, done }),
    ]);
  return [run('S1', '2,00', '2,04', '78,19'), run('S2', '2,00', '1,86', '71,29'), run('S3', '2,00', '1,90', '', 0)];
};

test('columns: chemicals share one by name, conditions and results follow, only recorded ones', () => {
  const { columns } = sampleView(aspirin(), COND);
  assert.deepEqual(
    columns.map(c => c.label),
    ['Acid salicylic', 'H₂SO₄', 'Dung môi', 'H₃PO₄', 'Khối lượng sau phản ứng', 'Hiệu suất'],
  );
});

test('sample row: last recorded value, never a sum; first step date; progress', () => {
  const [s1, , s3] = sampleView(aspirin(), COND).groups;
  assert.equal(s1.cells['chem:dung môi'].v, '4');
  assert.equal(s1.date, '2026-10-13');
  assert.equal(s1.rows[1].date, '2026-10-14');
  assert.deepEqual([s3.done, s3.total], [2, 3]);
});

test('average counts samples that finished the last step with a yield', () => {
  const { average } = sampleView(aspirin(), COND);
  assert.deepEqual(average.codes, ['S1', 'S2']);
  assert.deepEqual(average.excluded, ['S3']);
  assert.equal(average.values['res:yield'].toFixed(2), '74.74');
  assert.equal(average.values['res:m1'].toFixed(2), '1.95');
});

test('a sample shows only its own steps and stays one group', () => {
  const carried = sample('S4', [trial({ skip: true }), trial({ done: 0 })]);
  const [g] = sampleView([carried], COND).groups;
  assert.deepEqual(g.rows.map(r => r.index), [1]);
  assert.deepEqual([g.done, g.total], [0, 1]);
});

test('different units in one column: kept per cell, no conversion, no average', () => {
  const s = [
    sample('A', [trial({ chems: [chem('NaOH', '1', 'g')], res: { yield: '50' } })]),
    sample('B', [trial({ chems: [chem('NaOH', '500', 'mg')], res: { yield: 'abc' } })]),
  ];
  const { columns, groups, average } = sampleView(s, COND);
  assert.equal(columns[0].mixed, true);
  assert.deepEqual(groups[1].cells['chem:naoh'], { v: '500', u: 'mg' });
  assert.equal(average.values['chem:naoh'], undefined);
  assert.equal(average.values['res:yield'], 50);
});

test('concentration and conditions stay on their step', () => {
  const c = chem('HCl', '1', 'mL');
  const [g] = sampleView([sample('A', [trial({ chems: [c], cond: { conc: { [c.id]: { v: '6' } }, temp: { v: '85' } } })])], COND).groups;
  assert.deepEqual(g.rows[0].cells['conc:hcl'], { v: '6', u: 'M' });
  assert.deepEqual(g.rows[0].cells['cond:temp'], { v: '85', u: '°C' });
  assert.equal(g.cells['cond:temp'], undefined);
});

test('nothing finished: no average row', () => {
  assert.equal(sampleView([sample('A', [trial({ done: 0 })])], COND).average, null);
});

const volt = { id: 'fv', name: 'Điện áp', unit: 'V' };
const typed = o => ({ values: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { v }])) });

test('F28 fields: after results, before notes, in procedure order; sample row takes the last recorded value', () => {
  const steps = [
    { id: 's1', fields: [volt, { id: 'fm', name: 'Khuấy', unit: '' }, { id: 'fh', name: 'Ẩn', unit: '', hidden: true }] },
    { id: 's2', fields: [{ id: 'fv2', name: 'Điện áp', unit: 'V' }] },
    { id: 's3' },
  ];
  const s = sample('S1', [
    trial({ ...typed({ fm: '300', fv: '10', fh: '1' }), note: 'x', res: { purity: { v: '9', u: '%' } } }),
    trial(typed({ fv2: '12' })),
    trial(typed({ fv: '99' })),
  ]);
  const later = sample('S2', [trial(typed({ fm: '200' }))]);
  const { columns, groups } = sampleView([later, s], COND, steps);
  assert.deepEqual(columns.map(c => c.label), ['Độ tinh khiết', 'Điện áp', 'Khuấy', 'Ghi chú']);
  assert.equal(columns[1].unit, 'V');
  assert.deepEqual(groups[1].cells[columns[1].id], { v: '12', u: 'V' });
  assert.equal(groups[1].rows[2].cells[columns[1].id], undefined);
  assert.deepEqual(sampleView([s], COND).columns.map(c => c.label), ['Độ tinh khiết', 'Ghi chú']);
});

test('F29 field average reads 12,5 as 12.5, skips other text and names those samples', () => {
  const run = (code, v) => sample(code, [trial({ ...(v ? typed({ fv: v }) : {}), res: { yield: '50' } })]);
  const { columns, average } = sampleView([run('A', '12,5'), run('B', '13.5'), run('C', 'đạt'), run('D')], COND, [{ id: 's1', fields: [volt] }]);
  const id = columns.find(c => c.kind === 'field').id;
  assert.equal(average.values[id], 13);
  assert.deepEqual(average.notNumber, { [id]: ['C'] });
  assert.deepEqual(average.codes, ['A', 'B', 'C', 'D']);
});
