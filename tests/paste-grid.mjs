import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGrid, isRange, parseQty, parseNumber, matchUnit, guessColumns, looksLikeHeader, headerSignature, plan, LIMITS } from '../dist-server/src/lib/paste-grid.js';

const T = '\t';
const master = [{ id: 'm-hcl', scope: 'shared', formula: 'HCl', name_en: 'Hydrochloric acid', cas: null, synonyms: ['HCl', 'axit clohidric'] }];
const base = (o) => ({ layout: 'samples', samples: [], startSample: 0, startChem: 0, master, usedCodes: new Set(), ...o });
const S = (id, code, stepDone = false) => ({ id, code, stepDone, chemCount: 1 });

test('parseGrid: CRLF, trailing break, quoted cell with tab and line break', () => {
  assert.deepEqual(parseGrid('a\tb\r\nc\td\r\n'), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(parseGrid('"x\ty"\t"l1\nl2"\tz'), [['x\ty', 'l1\nl2', 'z']]);
  assert.deepEqual(parseGrid('a\t\t\n\t\t\n'), [['a', '', '']]);
});

test('isRange: single cell is not a range', () => {
  assert.equal(isRange('hello'), false);
  assert.equal(isRange('hello\n'), false);
  assert.equal(isRange('a\tb'), true);
  assert.equal(isRange('a\nb'), true);
});

test('parseQty and units', () => {
  assert.deepEqual(parseQty('10ml', 'amt'), { ok: true, v: '10', u: 'mL' });
  assert.deepEqual(parseQty('2,5 g', 'amt'), { ok: true, v: '2.5', u: 'g' });
  assert.deepEqual(parseQty('28.5ML', 'amt'), { ok: true, v: '28.5', u: 'mL' });
  assert.deepEqual(parseQty('0.1M', 'conc'), { ok: true, v: '0.1', u: 'M' });
  assert.deepEqual(parseQty('60 độ', 'temp'), { ok: true, v: '60', u: '°C' });
  assert.deepEqual(parseQty('30p', 'time'), { ok: true, v: '30', u: 'min' });
  assert.deepEqual(parseQty('2h', 'time'), { ok: true, v: '2', u: 'h' });
  assert.deepEqual(parseQty('96%', 'conc'), { ok: true, v: '96', u: '% v/v', assumed: true });
  assert.deepEqual(parseQty('qua đêm', 'time'), { ok: false, reason: 'number' });
  assert.deepEqual(parseQty('20p - 30p', 'time'), { ok: false, reason: 'unreadable' });
  assert.deepEqual(parseQty('5 xyz', 'amt'), { ok: false, reason: 'unit' });
  assert.equal(parseNumber('1,5'), '1.5');
  assert.equal(parseNumber('1,234,5'), null);
  assert.equal(parseNumber('abc'), null);
  assert.equal(matchUnit('ML', 'amt'), 'mL');
});

test('headers and guess columns (vi, en, no header)', () => {
  const head = ['Hóa chất', 'Định lượng', 'Nồng độ', 'pH', 'Nhiệt độ', 'Thời gian', 'Hình ảnh', 'Nhận xét', 'Khối lượng ban đầu (g)', 'Khối lượng sau (g)', 'Hiệu suất (%)', 'Ghi chú'];
  assert.equal(looksLikeHeader(head), true);
  assert.equal(looksLikeHeader(['Nước', '10ml']), false);
  const rows = [['Nước', '10ml', '', '10', '', '', '', '', '', '', '', '']];
  assert.deepEqual(guessColumns(head, rows, head.length), ['chemName', 'amountUnit', 'conc', 'pH', 'temp', 'time', 'skip', 'note', 'm0', 'm1', 'yield', 'note']);
  assert.deepEqual(guessColumns(['Chemical', 'Amount', 'Unit'], [['NaCl', '5', 'g']], 3), ['chemName', 'amount', 'unit']);
  assert.deepEqual(guessColumns(null, [['10ml', 'x'], ['2g', 'y']], 2), ['amountUnit', 'skip']);
  assert.equal(headerSignature(['Hóa chất', 'Định lượng (g)']), 'hoa chat|dinh luong');
});

test('layout samples: row k goes to sample k, overwrite, blank never clears', () => {
  const r = plan(base({
    grid: [['NaCl', '5', 'g', 'a'], ['KCl', '', 'mg', '']],
    columns: ['chemName', 'amount', 'unit', 'note'],
    samples: [S('s1', 'A1'), S('s2', 'A2')],
  }));
  assert.ok(r.ok);
  assert.equal(r.existing.length, 2);
  assert.deepEqual(r.existing[0].set.chems[0], { slot: 0, name: 'NaCl', masterId: null, amount: '5', unit: 'g' });
  assert.equal(r.existing[0].set.note, 'a');
  assert.equal(r.existing[1].set.chems[0].amount, undefined);
  assert.equal(r.existing[1].set.chems[0].unit, 'mg');
  assert.equal(r.existing[1].set.note, undefined);
});

test('layout samples: extra rows become new samples, codes validated', () => {
  const r = plan(base({
    grid: [['A1', '1'], ['A2', '2'], ['B7', '3'], ['B7', '4']],
    columns: ['code', 'amount'],
    samples: [S('s1', 'A1'), S('s2', 'A9')],
    usedCodes: new Set(['A1', 'A9', 'Z1']),
  }));
  assert.ok(r.ok);
  assert.equal(r.existing.length, 2);
  assert.equal(r.existing[0].set.code, undefined); /* same as own code */
  assert.equal(r.existing[1].set.code, 'A2');
  assert.equal(r.created.length, 2);
  assert.equal(r.created[0].code, 'B7');
  assert.equal(r.created[1].code, undefined); /* duplicate inside the paste */
  assert.ok(r.skipped.some(s => s.reason === 'code-dup' && s.value === 'B7'));
  const taken = plan(base({ grid: [['Z1', '1']], columns: ['code', 'amount'], samples: [S('s1', 'A1')], usedCodes: new Set(['A1', 'Z1']) }));
  assert.ok(taken.skipped.some(s => s.reason === 'code-dup'));
});

test('step done: cells skipped and reported, code still applies', () => {
  const r = plan(base({
    grid: [['Q1', 'NaCl', '5']], columns: ['code', 'chemName', 'amount'],
    samples: [S('s1', 'A1', true)], usedCodes: new Set(['A1']),
  }));
  assert.ok(r.ok);
  assert.equal(r.existing[0].set.code, 'Q1');
  assert.equal(r.existing[0].set.chems.length, 0);
  assert.ok(r.skipped.some(s => s.reason === 'done'));
  const t = plan(base({ layout: 'trial', grid: [['NaCl', '5']], columns: ['chemName', 'amount'], samples: [S('s1', 'A1', true)] }));
  assert.ok(t.ok);
  assert.equal(t.existing.length, 0);
  assert.ok(t.skipped.some(s => s.reason === 'done'));
});

test('layout trial: rows are chemicals, scalars take the first value, mixed reported', () => {
  const grid = [
    ['Nước', '28.5ml', '', '10', '', '3h', 'nhận xét 1', '', '', '', 'ghi 1'],
    ['EA', '57ml', '', '', '', '', '', '', '', '', ''],
    ['HCl', '150ml', '0.1M', '', '60 độ', '', 'nhận xét 2', '', '', '', ''],
    ['Cồn', '114ml', '96%', '', '4 độ', 'qua đêm', '', '10,06', '0,4', '3.976143141', ''],
    ['', '', '', '', '', '', '', '', '', '', ''],
  ];
  const columns = ['chemName', 'amountUnit', 'conc', 'pH', 'temp', 'time', 'note', 'm0', 'm1', 'yield', 'note'];
  const r = plan(base({ layout: 'trial', grid, columns, samples: [S('s1', 'A1')] }));
  assert.ok(r.ok);
  const set = r.existing[0].set;
  assert.equal(set.chems.length, 4);
  assert.deepEqual(set.chems.map(c => c.slot), [0, 1, 2, 3]);
  assert.deepEqual(set.chems[2], { slot: 2, name: 'Hydrochloric acid', masterId: 'm-hcl', amount: '150', unit: 'mL', conc: { v: '0.1', u: 'M' } });
  assert.deepEqual(set.cond.temp, { v: '60', u: '°C' });
  assert.equal(set.cond.pH, '10');
  assert.deepEqual(set.cond.time, { v: '3', u: 'h' });
  assert.deepEqual(set.res.m0, { v: '10.06', u: 'g' });
  assert.deepEqual(set.res.m1, { v: '0.4', u: 'g' });
  assert.equal(set.res.yield, '3.98');
  assert.equal(set.note, 'nhận xét 1; nhận xét 2; ghi 1');
  assert.ok(r.skipped.some(s => s.reason === 'mixed' && s.field === 'temp'));
  assert.ok(r.skipped.some(s => s.reason === 'number' && s.field === 'time' && s.value === 'qua đêm'));
  assert.ok(r.skipped.some(s => s.reason === 'not-in-master' && s.level === 'info'));
  assert.ok(r.skipped.some(s => s.reason === 'assumed'));
});

test('layout trial: unreadable time is skipped, nothing stored', () => {
  const r = plan(base({ layout: 'trial', grid: [['NaCl', 'qua đêm']], columns: ['chemName', 'time'], samples: [S('s1', 'A1')] }));
  assert.ok(r.ok);
  assert.equal(r.existing[0].set.cond.time, undefined);
  assert.ok(r.skipped.some(s => s.reason === 'number' && s.level === 'skip'));
});

test('layout trial: start slot follows the anchor chemical', () => {
  const r = plan(base({ layout: 'trial', grid: [['A'], ['B']], columns: ['chemName'], samples: [S('s1', 'A1')], startChem: 2 }));
  assert.deepEqual(r.existing[0].set.chems.map(c => c.slot), [2, 3]);
});

test('limits and empty mapping', () => {
  const big = Array.from({ length: LIMITS.rows + 1 }, () => ['x']);
  assert.deepEqual(plan(base({ grid: big, columns: ['note'], samples: [S('s1', 'A1')] })), { ok: false, reason: 'limit-rows' });
  assert.deepEqual(plan(base({ grid: [['x']], columns: ['skip'], samples: [S('s1', 'A1')] })), { ok: false, reason: 'no-columns' });
  const many = Array.from({ length: LIMITS.newSamples + 2 }, (_, i) => ['n' + i]);
  assert.deepEqual(plan(base({ grid: many, columns: ['note'], samples: [S('s1', 'A1')] })), { ok: false, reason: 'limit-new' });
  const chems = Array.from({ length: LIMITS.chems + 1 }, (_, i) => ['c' + i]);
  assert.deepEqual(plan(base({ layout: 'trial', grid: chems, columns: ['chemName'], samples: [S('s1', 'A1')] })), { ok: false, reason: 'limit-chems' });
});

test('plan is deterministic', () => {
  const i = base({ grid: [['NaCl', '5g']], columns: ['chemName', 'amountUnit'], samples: [S('s1', 'A1')] });
  assert.deepEqual(plan(i), plan(i));
});
