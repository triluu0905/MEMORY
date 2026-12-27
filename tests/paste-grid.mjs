import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGrid, isRange } from '../dist-server/src/lib/paste-text.js';
import { headerStepField, pasteFields, restoreColumns, savedColumns } from '../dist-server/src/lib/paste-fields.js';
import { parseQty, parseNumber, matchUnit, guessColumns, looksLikeHeader, headerSignature, plan, LIMITS } from '../dist-server/src/lib/paste-grid.js';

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

/* ---------- step fields (specs/step-fields F33, F34) ---------- */
const V = { id: 'fv', name: 'Điện áp', unit: 'V' };
const RPM = { id: 'fr', name: 'Tốc độ khuấy', unit: 'vòng/phút' };
const HID = { id: 'fh', name: 'Độ nhớt', unit: 'cP', hidden: true };
const step = { fields: [V, RPM, HID] };
const own = pasteFields(step);

test('F33: a header names the field with the same name and unit', () => {
  const id = (h, fields = own) => headerStepField(h, fields)?.id;
  for (const h of ['Điện áp', ' điện  ÁP ', 'Điện áp (V)', 'Điện áp [V]', 'Điện áp'.normalize('NFD')]) assert.equal(id(h), 'fv', h);
  for (const h of ['Điện áp (mV)', 'Điện áp (', '', '(V)', 'Dien ap', 'Độ nhớt (cP)']) assert.equal(id(h), undefined, h);
  assert.equal(id('Tỉ lệ (A)', [{ id: 'x', name: 'Tỉ lệ (A)', unit: '' }]), 'x', 'brackets inside the name itself');
  const twins = [{ id: 'a', name: 'Mạ', unit: '' }, { id: 'b', name: 'Má', unit: '' }];
  assert.equal(headerStepField('Ma', twins, true), undefined, 'two fields without accents: no guess');
});

test('F33: guessing prefers the exact field, then the built-in column, then the field without accents', () => {
  const g = (head, fields = own) => guessColumns(head, [], head.length, fields);
  assert.deepEqual(g(['Mã mẫu', 'Điện áp (V)', 'Tốc độ khuấy', 'Dien ap']), ['code', 'f:fv', 'f:fr', 'skip'], 'a field is guessed once');
  assert.deepEqual(g(['Tốc độ khuấy (rpm)'])[0], guessColumns(['Tốc độ khuấy (rpm)'], [], 1)[0]);
  assert.deepEqual(g(['Mã'], [{ id: 'm', name: 'Mạ', unit: '' }]), ['code']);
  assert.deepEqual(g(['Dien ap']), ['f:fv']);
  assert.deepEqual(g(['Độ nhớt', 'Cột lạ']), ['skip', 'skip'], 'hidden or unknown: no field is chosen or created');
  assert.equal(looksLikeHeader(['Điện áp', 'Tốc độ khuấy'], own), true);
});

test('F33: text is stored as typed; blanks never clear; done trials and unknown fields get nothing', () => {
  const samples = [S('s1', 'A1'), S('s2', 'A2'), S('s3', 'A3', true), S('s4', 'A4')];
  const r = plan(base({ fields: own, samples, columns: ['f:fv', 'note', 'f:gone', 'f:fh'], grid: [['12,5', 'a', 'x', 'y'], ['', 'b', 'x', 'y'], ['9', 'c', 'x', 'y'], ['<0,5', 'd', 'x', 'y']] }));
  assert.ok(r.ok);
  const got = Object.fromEntries(r.existing.map((e) => [e.sampleId, e.set.values]));
  assert.deepEqual([got.s1, got.s2, got.s3, got.s4], [{ fv: '12,5' }, undefined, undefined, { fv: '<0,5' }]);
  assert.ok(r.skipped.some((s) => s.reason === 'done'));
  assert.deepEqual(plan(base({ fields: own, samples, columns: ['f:gone'], grid: [['1']] })), { ok: false, reason: 'no-columns' });
});

test('F33: too long, repeated field and different rows of one trial are reported', () => {
  const one = (columns, grid, layout = 'samples') => plan(base({ fields: own, samples: [S('s1', 'A1')], columns, grid, layout }));
  const long = one(['f:fv', 'note'], [['x'.repeat(41), 'n']]);
  assert.equal(long.existing[0].set.values, undefined);
  assert.ok(long.skipped.some((s) => s.reason === 'too-long' && s.level === 'skip'));
  const twice = one(['f:fv', 'f:fv'], [['1', '2']]);
  assert.deepEqual(twice.existing[0].set.values, { fv: '1' });
  assert.ok(twice.skipped.some((s) => s.reason === 'field-twice'));
  const rows = one(['f:fv', 'chemName'], [['', 'NaCl'], ['5', 'KCl'], ['6', 'HCl']], 'trial');
  assert.deepEqual(rows.existing[0].set.values, { fv: '5' });
  assert.ok(rows.skipped.some((s) => s.reason === 'mixed' && s.level === 'info'));
  assert.deepEqual(one(['f:fv'], [['a\nb']]).existing[0].set.values, { fv: 'a b' });
});

test('F34: a saved mapping never selects a field the target step does not have', () => {
  const head = ['Điện áp', 'Ghi chú'];
  const saved = savedColumns(['f:fv', 'note'], head, ['f:fv', 'note']);
  const other = [{ id: 'zz', name: 'Điện áp', unit: 'V' }];
  const at = (fields, h = head, s = saved) => restoreColumns(s, h, guessColumns(h, [], 2, fields), fields);
  assert.deepEqual(at(own), ['f:fv', 'note']);
  assert.deepEqual(at([RPM]), ['skip', 'note'], 'no such field here');
  assert.deepEqual(at(other), ['f:zz', 'note'], 'same name in another step: guessed again');
  assert.deepEqual(at(own, ['Điện áp (mV)', 'Ghi chú']), ['skip', 'note'], 'the unit in the header changed');
  const old = { cols: ['skip', 'note'] };
  assert.deepEqual(at(own, head, old), ['f:fv', 'note'], 'saved before the field existed');
  const refused = savedColumns(['skip', 'note'], head, ['f:fv', 'note']);
  assert.deepEqual(at(own, head, refused), ['skip', 'note'], 'the user refused this guess');
  const moved = savedColumns(['skip', 'f:fv'], head, ['f:fv', 'note']);
  assert.deepEqual(at(own, head, moved), ['skip', 'f:fv'], 'never the same field twice');
});
