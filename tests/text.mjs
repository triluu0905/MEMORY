import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { esc, slugify } from '../dist-server/src/lib/text.js';

test('esc makes text safe in markup and in both kinds of quotes', () => {
  assert.equal(esc(`<b a="1" c='2'>&`), '&lt;b a=&quot;1&quot; c=&#39;2&#39;&gt;&amp;');
  assert.equal(esc(null), '');
  assert.equal(esc(undefined), '');
  assert.equal(esc(0), '0');
});

test('slugify keeps every Vietnamese letter, capital Đ included', () => {
  assert.equal(slugify('Đại học Đà Nẵng'), 'dai-hoc-da-nang');
  assert.equal(slugify('  Mẫu bê tông số 1! '), 'mau-be-tong-so-1');
  assert.equal(slugify('!!'), '');
});

test('slugify never ends with a dash after the cut at 40 characters', () => {
  assert.equal(slugify('a'.repeat(39) + ' bcd'), 'a'.repeat(39));
});

// Eight screens once had their own copy of esc, and a second slugify dropped the capital Đ (2026-12-29).
// xlsx-steps.ts writes XML for Excel and also strips control characters, so it keeps its own function.
test('no file writes its own esc or slugify', async () => {
  const src = new URL('../src/', import.meta.url);
  const own = /'&amp;'|\/\[&<>|\b(function|const|let|var) (esc|slugify)\b/;
  const bad = [];
  for (const file of (await readdir(src, { recursive: true })).sort()) {
    if (!file.endsWith('.ts') || ['lib/text.ts', 'workspace/export/xlsx-steps.ts'].includes(file))
      continue;
    (await readFile(new URL(file, src), 'utf8')).split('\n').forEach((line, i) => {
      if (own.test(line)) bad.push(`src/${file}:${i + 1} ${line.trim()}`);
    });
  }
  assert.deepEqual(bad, [], 'import esc or slugify from src/lib/text.ts');
});
