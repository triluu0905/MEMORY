import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

// Every Vietnamese string a screen passes to t()/translateText() needs an English entry, or English users see Vietnamese.
const map = JSON.parse(await readFile(new URL('../src/lib/language-map.json', import.meta.url), 'utf8'));
// Same files as before the src split: the former top-level modules. workspace/, shell/ and flowchart/ were never scanned here.
const dirs = ['pages', 'lib', 'ui', 'chemicals', 'access'];
const files = (await Promise.all(dirs.map(async d => (await readdir(new URL(`../src/${d}`, import.meta.url))).filter(f => f.endsWith('.ts')).map(f => `${d}/${f}`)))).flat().concat('workspace/entry.ts');
for (const file of files) {
  test(`${file}: every translated string has an English entry`, async () => {
    const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
    const literals = [...source.matchAll(/\b(?:t|translateText)\('((?:[^'\\]|\\.)*)'\)/g)].map(m => m[1].replace(/\\'/g, "'"));
    const missing = [...new Set(literals)].filter(text => !(text in map));
    assert.deepEqual(missing, []);
  });
}
