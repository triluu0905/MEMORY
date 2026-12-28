// Own page background (specs/settings, B15).
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_GUIDE,
  CODE_MAX,
  PATTERNS,
  SHAPES_MAX,
  backgroundSvg,
  hardToRead,
  parseBackground,
} from '../dist-server/src/shell/page-background.js';

const error = (code) => {
  const parsed = parseBackground(code);
  assert.equal(parsed.ok, false, code);
  return parsed.error;
};

test('every pattern draws with numbers only', () => {
  for (const pattern of PATTERNS) {
    for (const gap of [8, 64]) {
      const parsed = parseBackground(`[page pattern: ${pattern}, gap: ${gap}]`);
      assert.ok(parsed.ok, pattern);
      assert.doesNotMatch(backgroundSvg(parsed.background), /NaN|undefined/, pattern);
    }
  }
});

test('an own tile draws each shape', () => {
  const parsed = parseBackground(`[page color: #F8FAFC
  [tile: 24 24
    [line: 0 0 24 24, color #cbd5e1, weight 2]
    [curve: 0 0 12 12 24 0]
    [circle: 12 12 3, color #94a3b8]
    [rect: 1 1 4 4, weight 1]
  ]
]`);
  assert.ok(parsed.ok);
  assert.equal(parsed.background.color, '#f8fafc');
  assert.equal(parsed.background.tile.shapes.length, 4);
  assert.match(backgroundSvg(parsed.background), /<circle cx="12" cy="12" r="3" fill="#94a3b8"\/>/);
});

test('anything outside the form rejects the whole code', () => {
  assert.equal(error('  '), 'empty');
  assert.equal(error(`[page]${' '.repeat(CODE_MAX)}`), 'too-long');
  assert.equal(error('[page] extra'), 'syntax');
  assert.equal(error('[page [tile: 8 8]'), 'syntax');
  assert.equal(error('[page color: red]'), 'value');
  assert.equal(error('[page color: url(x)]'), 'value');
  assert.equal(error('[page gap: 4]'), 'range');
  assert.equal(error('[page image: x]'), 'name');
  assert.equal(error('[page [tile: 8 8 [script: 1]]]'), 'name');
  assert.equal(error('[page [tile: 8 8 [constructor: 1]]]'), 'name');
  assert.equal(error('[page [tile: 8 8 [circle: 1 1 -2]]]'), 'range');
  assert.equal(error('[page [tile: 8 8 [circle: 1 1 2, color #fff"/>]]]'), 'value');
  assert.equal(error('[page gap: 20 [tile: 8 8]]'), 'mix');
  assert.equal(error(`[page [tile: 8 8 ${'[circle: 1 1 1]'.repeat(SHAPES_MAX + 1)}]]`), 'shapes');
});

test('the error names the line', () => {
  assert.equal(parseBackground('[page color: #ffffff,\n gap: 3]').line, 2);
  assert.equal(parseBackground('[page\n [tile: 8 8\n  [star: 1]\n ]\n]').line, 3);
});

test('a dark page color is flagged and the guide holds a valid form', () => {
  assert.equal(hardToRead('#123456'), true);
  assert.equal(hardToRead('#f8fafc'), false);
  assert.match(AI_GUIDE, /tile/);
});
