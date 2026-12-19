import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import test from 'node:test';

// Scan every Vietnamese string literal in src/**/*.ts, including text joined with + and plain assignments that the
// node-by-node checks in i18n-coverage.mjs cannot see. A piece of text counts as covered when it appears in
// language-map.json or in a pattern of i18n.ts (whole, or as a fragment between the {0} slots).
// Known gaps live in i18n-literals-baseline.json: the test fails only on NEW gaps. Fix a gap, then remove its line.
// Refresh the baseline after fixing gaps: node tests/i18n-literals.mjs --write-baseline
const root = new URL('../src/', import.meta.url);
const baselineUrl = new URL('./i18n-literals-baseline.json', import.meta.url);
const VI = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

const map = JSON.parse(await readFile(new URL('lib/language-map.json', root), 'utf8'));
const i18n = await readFile(new URL('lib/i18n.ts', root), 'utf8');
const patterns = [...i18n.matchAll(/^\s*\['((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)'\]/gm)].map(m => m[1]);
const fragments = patterns.flatMap(p => p.split(/\{[^}]*\}/).map(x => x.trim()).filter(Boolean));
const known = [...Object.keys(map), ...patterns, ...fragments];

// Text that stays Vietnamese on purpose. Keep this list short and say why.
const INTENTIONAL = [
  'lib/auth-language.ts: Chuyển sang tiếng Việt', // the switch button names the language it switches to
  // The Excel export is a Vietnamese-only document: its other cells are Vietnamese too.
  'workspace/export/xlsx-steps.ts:',
];

const walk = async dir => (await Promise.all((await readdir(new URL(dir, root), { withFileTypes: true }))
  .map(f => f.isDirectory() ? walk(`${dir}${f.name}/`) : [`${dir}${f.name}`]))).flat();

export async function findGaps() {
  const gaps = new Set();
  for (const file of (await walk('')).filter(f => f.endsWith('.ts'))) {
    const source = (await readFile(new URL(file, root), 'utf8'))
      .replace(/\/\*[\s\S]*?\*\//g, '')
      // `en ? 'English' : 'Vietnamese'` is a screen that picks its own language (flowchart editor): already translated.
      .replace(/\ben\s*\?\s*'(?:[^'\\\n]|\\.)*'\s*:\s*'(?:[^'\\\n]|\\.)*'/g, '').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
    for (const m of source.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
      const literal = m[1] ?? m[2] ?? m[3];
      const pieces = literal.split(/<[^>]*>|<[^>]*$|="|"|\$\{[^}]*\}/).map(x => x.replace(/^[<>\s]+|[<>\s]+$/g, '')).filter(Boolean);
      for (const piece of pieces) {
        const gap = `${file}: ${piece}`;
        if (VI.test(piece) && !known.some(k => k.includes(piece)) && !INTENTIONAL.some(i => gap.startsWith(i))) gaps.add(gap);
      }
    }
  }
  return [...gaps].sort();
}

if (process.argv.includes('--write-baseline')) {
  const gaps = await findGaps();
  await writeFile(baselineUrl, JSON.stringify(gaps, null, 2) + '\n');
  console.log(`Baseline written: ${gaps.length} known gaps.`);
} else {
  test('no new Vietnamese literal without an English entry', async () => {
    const baseline = new Set(JSON.parse(await readFile(baselineUrl, 'utf8')));
    const added = (await findGaps()).filter(g => !baseline.has(g));
    assert.deepEqual(added, [], 'Add each text to language-map.json (or a pattern in i18n.ts). Then run the test again.');
  });
}
