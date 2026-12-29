/* Every Vietnamese text the source can put on screen must come out of the real translator with no Vietnamese left.
 * The scan reads the syntax tree, so it sees text inside `${...}`, in function arguments and in joined pieces.
 * A missing key is not always fully Vietnamese on screen: the general patterns translate the parts they know
 * ("Account, security, giao diện và dữ liệu của bạn."), and that half-translated result fails here too. */
import { expandButtonCalls } from './helpers/button-calls.mjs';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { loadTranslator } from './helpers/translator.mjs';
import { isVietnamese } from './helpers/vietnamese.mjs';
import { screenTexts } from './helpers/screen-texts.mjs';

// Text that stays Vietnamese on purpose, or is only a piece of a longer text. Keep this list short and say why.
const EXCEPT = new Set([
  'lib/auth-language.ts: Chuyển sang tiếng Việt', // the switch button names the language it switches to
  'shell/app-shell.ts: Tín', // placeholder, replaced by the signed-in user's name
  'workspace/project/task-ui.ts: chưa ai', // inside a history line, "Giao bước 2 cho chưa ai"
  // Second half of the toast "Đã dán mẫu A1. 2 giá trị không dán…", which has its own pattern.
  'workspace/samples/sample-clip.ts: . 7 giá trị không dán vì bước không có trường cùng tên và đơn vị',
]);
// The Excel export is a Vietnamese-only document, built outside the screen.
const VIETNAMESE_ONLY = new Set(['workspace/export/xlsx-steps.ts', 'workspace/export/zip-xlsx.ts']);

const src = new URL('../src/', import.meta.url);
const i18n = await loadTranslator();
i18n.setLanguage('en');

function gapsIn(file, source) {
  const gaps = new Set();
  for (const text of screenTexts(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true))) {
    if (!isVietnamese(text) || EXCEPT.has(`${file}: ${text}`)) continue;
    const shown = i18n.translateText(text);
    if (isVietnamese(shown)) gaps.add(`${file}: ${text}${shown === text ? '' : `  =>  ${shown}`}`);
  }
  return [...gaps];
}

test('every Vietnamese text in src/ translates completely', async () => {
  const files = (await readdir(src, { recursive: true })).filter(
    (f) => f.endsWith('.ts') && f !== 'lib/i18n.ts' && !VIETNAMESE_ONLY.has(f),
  );
  const gaps = [];
  for (const file of files.sort())
    gaps.push(...gapsIn(file, expandButtonCalls(await readFile(new URL(file, src), 'utf8'))));
  assert.deepEqual(
    gaps,
    [],
    'Add each whole text to language-map.json, or a pattern in i18n.ts when it holds a value.',
  );
});

// The scan itself: each line is a way a new text once slipped past the older checks.
test('the scan sees a missing text wherever it is written', () => {
  const missing = 'Chữ thử nghiệm, bảo mật';
  for (const code of [
    `x = '${missing}'`,
    `x = \`<div>\${head('Cài đặt', '${missing}')}</div>\``,
    `x = \`<p>\${a ? '${missing}' : ''}</p>\``,
    `x = '<p>' + (a ? '${missing}' : 'Lưu') + '</p>'`,
    `x = '<input id="' + id + '" placeholder="${missing}">'`,
    `x = [{ label: '${missing}' }]`,
    `x = '<b>${missing} ' + n + '</b>'`,
  ]) {
    assert.equal(gapsIn('sample.ts', code).length, 1, code);
  }
});
