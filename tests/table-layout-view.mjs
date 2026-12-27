// The experiments table drawn by an own layout (specs/table-layout). L numbers are rows of ACCEPTANCE.md.
import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyLayout, parseLayout, textOn } from '../dist-server/src/lib/table-layout.js';
import { ownTable } from '../dist-server/src/lib/table-layout-view.js';

const read = (code) => parseLayout(code).layout;
const COLUMNS = [
  { id: 'sample_id', head: '<th class="nar"><span>Mã mẫu</span></th>' },
  { id: 'method', head: '<th><span>Cách làm</span></th>' },
  { id: 'result', head: '<th><span>Kết quả</span></th>' },
  { key: 'k', name: 'pH', unit: '', head: '<th class="fc"><span id="fh-0">pH</span></th>' },
  { id: 'note', head: '<th><span>Ghi chú</span></th>' },
];
const CELLS = [
  '<td class="no">S1</td>',
  '<td>M</td>',
  '<td class="lk" inert>R</td>',
  '<td class="fc"><input aria-labelledby="fh-0"></td>',
  '<td>N</td>',
];
const texts = (html) =>
  [...html.matchAll(/<td[^>]*>(?:<div class="tlc">)?(.*?)(?:<\/div>)?<\/td>/g)].map((m) => m[1]);
const heads = (html) =>
  [...html.matchAll(/<th[^>]*>(.*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]*>/g, ''));

test('L17: moved and hidden columns keep each cell under its header, with its own markup', () => {
  const t = ownTable(read('[table [row: field "pH", result] [hide: method]]'), COLUMNS, 100);
  assert.deepEqual(heads(t.head), ['Mã mẫu', 'pH', 'Kết quả', 'Ghi chú']);
  assert.deepEqual(texts(t.row(CELLS)), ['S1', '<input aria-labelledby="fh-0">', 'R', 'N']);
  assert.ok(t.row(CELLS).includes('<td class="lk" inert><div class="tlc">R</div></td>'));
  assert.equal(t.span, 4);
});

test('L11: an own name shows as text, keeps the real name on hover and is not translated', () => {
  const t = ownTable(read('[table [result: label "<img src=x onerror=alert(1)>"]]'), COLUMNS, 100);
  assert.ok(!t.head.includes('<img'));
  assert.ok(t.head.includes('<th translate="no"><span title="Kết quả">&#60;img'));
});

test('R18: a setting that is absent adds no class and no style', () => {
  const t = ownTable(emptyLayout(), COLUMNS, 100);
  assert.equal(t.className, 'own');
  assert.equal(t.style, 'width:100%;min-width:722px');
  assert.ok(!t.row(CELLS).includes('data-al'));
});

test('L57: widths, colors, size and lines come from the layout; text on a color reads at 4.5:1 or more', () => {
  const t = ownTable(
    read(
      '[table padding: 3, size: 22, background: #777777, header: #000000, lines: none [result: width 60, align right]]',
    ),
    COLUMNS,
    80,
  );
  assert.equal(t.className, 'own tl-pad tl-bg tl-head tl-none');
  for (const css of [
    '--tl-pad:3px',
    '--tb-body:22px',
    '--tl-bg:#777777',
    '--tl-headfg:#ffffff',
    'width:598px',
    'zoom:0.8',
  ])
    assert.ok(t.style.split(';').includes(css), `${css} in ${t.style}`);
  assert.ok(t.colgroup.includes('width:60px'));
  assert.ok(t.row(CELLS).includes('<td data-al="right" class="lk" inert>'));
  const light = (hex) =>
    [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const bg of ['#ffffff', '#000000', '#777777', '#1e3a8a', '#b91c1c']) {
    const [a, b] = [light(bg), light(textOn(bg))].sort((x, y) => y - x);
    assert.ok((a + 0.05) / (b + 0.05) >= 4.5, bg);
  }
});
