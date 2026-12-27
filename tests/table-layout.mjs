// Own layout of the experiments table (specs/table-layout). L and C numbers are rows of ACCEPTANCE.md.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import {
  CODE_MAX,
  arrangeColumns,
  codeForAi,
  emptyLayout,
  missingFields,
  parseLayout,
  textOn,
  writeLayout,
  changed,
  differs,
  hideColumn,
  moveColumn,
  redone,
  refKey,
  setColumn,
  setTable,
  showColumn,
  startHistory,
  startLayout,
  undone,
} from '../dist-server/src/lib/table-layout.js';

const SPEC = `[table padding: 8, size: 12, background: #ffffff, header: #f1f5f9, lines: rows
  [row: sample_id, result, field "Điện áp (V)", condition]
  [hide: images, note]
  [result: label "Kết quả đo", width 180, align left]
]`;
const read = (code) => {
  const got = parseLayout(code);
  assert.equal(got.ok, true, `${code} -> ${got.error} line ${got.line}`);
  return got.layout;
};
const refused = (code, error, line) => {
  const got = parseLayout(code);
  assert.equal(got.ok, false, code);
  if (error) assert.equal(got.error, error, code);
  if (line) assert.equal(got.line, line, code);
};
const column = (name, unit = '', key = name + unit) => ({ key, name, unit });
const BASE = ['sample_id', 'method', 'chemicals', 'concentration', 'condition', 'result'].map(
  (id) => ({ id }),
);
const TAIL = [{ id: 'images' }, { id: 'note' }];
const names = (placed) => placed.map((p) => p.column.id ?? p.column.key);

test('L1: the spec example reads, and reading the written code gives the same layout', () => {
  const layout = read(SPEC);
  assert.equal(writeLayout(layout), SPEC);
  assert.deepEqual(read(writeLayout(layout)), layout);
});

test('L2: a setting that is absent is not written', () => {
  assert.equal(writeLayout(emptyLayout()), '[table\n]');
  assert.deepEqual(read('[table]'), emptyLayout());
  assert.equal(writeLayout(read('[table size: 14]')), '[table size: 14\n]');
});

test('L3: each limit is accepted at its edge and refused one past it', () => {
  const label = (n) => `[table [result: label "${'a'.repeat(n)}"]]`;
  for (const code of [
    '[table padding: 0]',
    '[table padding: 32]',
    '[table size: 10]',
    '[table size: 22]',
    '[table [result: width 60]]',
    '[table [result: width 400]]',
    label(1),
    label(60),
  ])
    read(code);
  refused('[table padding: 33]', 'padding');
  refused('[table padding: -1]', 'padding');
  refused('[table padding: 1.5]', 'padding');
  refused('[table size: 9]', 'size');
  refused('[table size: 23]', 'size');
  refused('[table [result: width 59]]', 'width');
  refused('[table [result: width 401]]', 'width');
  refused(label(0), 'name');
  refused(label(61), 'name');
  read('[table]'.padEnd(CODE_MAX, ' '));
  refused('[table]'.padEnd(CODE_MAX + 1, ' '), 'too-long');
  // Written without spaces it fits; the rewritten code, which is what gets stored, does not.
  const fields = Array.from({ length: 900 }, (_, i) => `field"${i}"`).join(',');
  const tight = `[table[row:${fields}]]`;
  assert.ok(tight.length <= CODE_MAX);
  refused(tight, 'too-long');
});

test('L4: a mistake says which line; blank code is its own case', () => {
  refused('[table\n  [row: result]\n  [hide: nothing]\n]', 'unknown', 3);
  refused('[table padding: 80]', 'padding', 1);
  refused('   \n ', 'empty');
});

test('L5: unknown or broken code is refused as a whole', () => {
  for (const code of [
    '[table colour: #ffffff]',
    '[table [rows: result]]',
    '[table [result: bold 1]]',
    '[table',
    '[table]]',
    '[table] x',
    'table',
    '[table [row: result, result]]',
    '[table [row: result] [hide: result]]',
    '[table [row: note] [row: result]]',
    '[table size: 12, size: 13]',
    '[table [result: width 80] [result: width 90]]',
    '[table [result: label "a]]',
    '[table [row: result,]]',
    '[table padding: 8,]',
    '[table padding: 8, [row: result]]',
    '[table ["row": result]]',
    '[table [field "A": label "B"]]',
  ])
    refused(code);
});

test('L6, C4: only six-digit colors and the listed words', () => {
  for (const value of ['red', '#fff', 'url(x)', '#ffffff;position:fixed', '#gggggg', '"#ffffff"'])
    refused(`[table background: ${value}]`);
  refused('[table lines: dotted]', 'lines');
  refused('[table [result: align justify]]', 'align');
  refused('[table lines: "rows"]', 'lines');
  refused('[table [result: align "left"]]', 'align');
  assert.equal(read('[table header: #ABCDEF]').table.header, '#abcdef');
});

test('L7, C10: fields named like built-in properties are ordered, hidden and sized like any other', () => {
  const cols = [column('constructor'), column('__proto__'), column('toString')];
  const layout = read(
    '[table [row: field "toString", field "__proto__"] [hide: field "constructor"] [field "__proto__": width 90]]',
  );
  const placed = arrangeColumns(layout, cols);
  assert.deepEqual(names(placed), ['toString', '__proto__']);
  assert.equal(placed[1].style.width, 90);
  for (const word of ['constructor', '__proto__', 'toString'])
    refused(`[table [row: ${word}]]`, 'unknown');
  refused('[table constructor: 1]', 'unknown');
  refused('[table [result: __proto__ 1]]', 'unknown');
});

test('L8: "Mã mẫu" stays shown and first whatever the code says', () => {
  for (const code of ['[table [hide: sample_id]]', '[table [row: result, sample_id]]'])
    assert.equal(arrangeColumns(read(code), [...BASE, ...TAIL])[0].column.id, 'sample_id');
});

test('L9: a column the code does not mention comes last, in the default order', () => {
  const layout = read('[table [row: result] [hide: note]]');
  assert.deepEqual(names(arrangeColumns(layout, [...BASE, column('pH'), ...TAIL])), [
    'sample_id',
    'result',
    'method',
    'chemicals',
    'concentration',
    'condition',
    'pH',
    'images',
  ]);
  assert.deepEqual(
    names(arrangeColumns(emptyLayout(), [...BASE, ...TAIL])),
    [...BASE, ...TAIL].map((c) => c.id),
  );
});

test('L10: only fields no step has are reported, hidden ones and closed steps included', () => {
  const steps = [
    { fields: [{ id: 'a', name: 'Điện áp', unit: 'V' }] },
    { fields: [{ id: 'b', name: 'pH', unit: '', hidden: true }] },
    {},
  ];
  const layout = read(
    '[table [row: field "Điện áp (V)", field "pH", field "Gone"] [field "Gone": width 80]]',
  );
  assert.deepEqual(missingFields(layout, steps), ['Gone']);
  assert.deepEqual(names(arrangeColumns(layout, [{ id: 'sample_id' }])), ['sample_id']);
});

test('L12, R20: columns with the same shown name share one line and stay together', () => {
  const cols = [column('A (V)', '', 'one'), column('x'), column('A', 'V', 'two')];
  const placed = arrangeColumns(
    read('[table [field "A (V)": width 100] [row: field "a (V)"]]'),
    cols,
  );
  assert.deepEqual(names(placed), ['one', 'two', 'x']);
  assert.deepEqual(
    placed.map((p) => p.style.width),
    [100, 100, undefined],
  );
  // Units keep their case.
  assert.deepEqual(
    names(
      arrangeColumns(read('[table [hide: field "c (mM)"]]'), [
        column('c', 'mM'),
        column('c', 'MM'),
      ]),
    ),
    ['cMM'],
  );
});

test('L13: the text for an AI holds column names and the look only', () => {
  const steps = [
    {
      fields: [
        { id: 'FIELDID', name: 'Điện áp', unit: 'V' },
        { id: 'f2', name: 'Secret', unit: '', hidden: true },
      ],
      name: 'STEPNAME',
      assignee: 'PERSON',
      values: { f1: { v: 'VALUE' } },
    },
  ];
  const text = codeForAi(read(SPEC), steps);
  assert.ok(text.includes('field "Điện áp (V)"') && text.endsWith(SPEC));
  for (const secret of ['STEPNAME', 'PERSON', 'VALUE', 'Secret', 'FIELDID'])
    assert.ok(!text.includes(secret), secret);
});

test('C1: 10,000 characters of rubbish are refused quickly', () => {
  for (const unit of ['[', '"', '\\', 'a', ',', '[table [row: ']) {
    const code = unit.repeat(CODE_MAX).slice(0, CODE_MAX);
    const start = process.hrtime.bigint();
    refused(code);
    assert.ok(Number(process.hrtime.bigint() - start) / 1e6 < 50, unit);
  }
});

test('C5: hidden characters are refused; quotes are escaped and add no entry', () => {
  for (const char of ['\u0000', '\t', '\u202e', '\u2066', '\u2028', '\u200f'])
    refused(`[table [result: label "a${char}b"]]`, 'bad-char');
  const layout = emptyLayout();
  layout.row.push({ field: 'a"] [hide: note' });
  layout.styles.push({ column: { id: 'result' }, style: { label: 'x\\"y' } });
  assert.deepEqual(read(writeLayout(layout)), layout);
  // A field name that already holds such a character can still be written and read back.
  read(
    codeForAi(emptyLayout(), [{ fields: [{ id: 'a', name: 'a\u202eb', unit: '' }] }])
      .split('\n\n')
      .at(-1),
  );
});

test('R10: text turns dark or light with the background', () => {
  assert.equal(textOn('#ffffff'), '#000000');
  assert.equal(textOn('#f1f5f9'), '#000000');
  assert.equal(textOn('#000000'), '#ffffff');
  assert.equal(textOn('#1e3a8a'), '#ffffff');
});

test('L57: text keeps a contrast of at least 4.5:1, middle gray included', () => {
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const background of ['#ffffff', '#000000', '#777777', '#e11d48', '#2d6bf9']) {
    const [low, high] = [light(background), light(textOn(background))].sort((a, b) => a - b);
    const contrast = (high + 0.05) / (low + 0.05);
    assert.ok(contrast >= 4.5, `${background}: ${contrast.toFixed(2)}`);
  }
});

test('L34: /api/me says the feature is off unless TABLE_LAYOUT is exactly true', () => {
  const script = `
    const { accountRoutes } = await import('./dist-server/server/routes/account.js');
    const me = accountRoutes.find((r) => r.method === 'GET' && r.pattern.test('/api/me'));
    let body = '';
    await me.handler({ res: { writeHead() {}, end(t) { body = t; } }, account: {} });
    process.stdout.write(String(JSON.parse(body).features.tableLayout));`;
  for (const [value, want] of [
    [undefined, 'false'],
    ['', 'false'],
    ['1', 'false'],
    ['TRUE', 'false'],
    ['true', 'true'],
  ]) {
    const env = { ...process.env, TABLE_LAYOUT: value };
    if (value === undefined) delete env.TABLE_LAYOUT;
    assert.equal(
      execFileSync(process.execPath, ['--input-type=module', '-e', script], {
        env,
        encoding: 'utf8',
      }),
      want,
      String(value),
    );
  }
});

/* ---------- editing (step 4) ---------- */

const built = (id) => ({ id });
const volt = { key: 'volt\u0001v', name: 'Điện áp', unit: 'V' };
const table = [built('sample_id'), built('method'), built('condition'), built('note'), volt];
const order = (layout) =>
  arrangeColumns(layout, table).map((s) => ('id' in s.column ? s.column.id : s.column.name));

test('L11 the first edit starts from the hidden columns and row density', () => {
  const l = startLayout([{ id: 'note' }, { field: 'Điện áp (V)' }, { id: 'note' }], true);
  assert.equal(l.table.padding, 3);
  assert.deepEqual(order(l), ['sample_id', 'method', 'condition']);
  assert.deepEqual(read(writeLayout(l)), l);
  assert.deepEqual(startLayout([], false), emptyLayout());
});

test('moving: any column but "Mã mẫu", which stays first; hidden and absent entries keep their place', () => {
  const l = moveColumn(emptyLayout(), table, volt, built('method'));
  assert.deepEqual(order(l), ['sample_id', 'Điện áp', 'method', 'condition', 'note']);
  assert.equal(moveColumn(l, table, built('sample_id'), volt), l);
  assert.equal(moveColumn(l, table, volt, built('sample_id')), l);
  const away = { ...emptyLayout(), row: [{ id: 'method' }, { field: 'Không còn' }] };
  const moved = moveColumn(away, table, built('note'), built('method'));
  const row = moved.row.map(refKey);
  assert.equal(row.indexOf(refKey({ field: 'Không còn' })), row.indexOf('method') + 1);
  assert.deepEqual(read(writeLayout(moved)), moved);
});

test('L18 hide and show: a shown column comes last, "Mã mẫu" cannot be hidden', () => {
  const l = hideColumn(moveColumn(emptyLayout(), table, built('note'), built('method')), built('note'));
  assert.deepEqual(order(l), ['sample_id', 'method', 'condition', 'Điện áp']);
  assert.deepEqual(order(showColumn(l, built('note'))).at(-1), 'note');
  assert.equal(hideColumn(l, built('sample_id')), l);
});

test('settings: undefined goes back to default, a label is tidied and only for built-ins', () => {
  let l = setColumn(emptyLayout(), built('method'), { label: '  Cách\u202e   làm ', width: 200 });
  assert.deepEqual(l.styles[0].style, { label: 'Cách làm', width: 200 });
  l = setColumn(l, built('method'), { label: 'x'.repeat(99) });
  assert.equal(l.styles[0].style.label.length, 60);
  l = setColumn(l, built('method'), { label: '', width: undefined });
  assert.deepEqual(l, emptyLayout());
  assert.deepEqual(setColumn(emptyLayout(), volt, { label: 'Khác' }), emptyLayout());
  const t = setTable(emptyLayout(), { size: 14 });
  assert.deepEqual(setTable(t, { size: undefined }), emptyLayout());
});

test('L20 the edit has its own undo; a step that changes nothing is not recorded', () => {
  let e = startHistory(emptyLayout());
  assert.equal(changed(e, emptyLayout()), e);
  e = changed(e, setTable(e.now, { size: 14 }));
  e = changed(e, hideColumn(e.now, built('note')));
  assert.equal(differs(e), true);
  e = undone(undone(undone(e)));
  assert.equal(differs(e), false);
  e = redone(e);
  assert.equal(e.now.table.size, 14);
  assert.equal(e.future.length, 1);
  assert.equal(changed(e, setTable(e.now, { size: 15 })).future.length, 0);
});
