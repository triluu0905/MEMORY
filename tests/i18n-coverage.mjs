import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

// Every Vietnamese string a screen passes to t()/translateText() needs an English entry, or English users see Vietnamese.
const map = JSON.parse(await readFile(new URL('../src/language-map.json', import.meta.url), 'utf8'));
const files = (await readdir(new URL('../src', import.meta.url))).filter(f => f.endsWith('.ts'));
for (const file of files) {
  test(`${file}: every translated string has an English entry`, async () => {
    const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
    const literals = [...source.matchAll(/\b(?:t|translateText)\('((?:[^'\\]|\\.)*)'\)/g)].map(m => m[1].replace(/\\'/g, "'"));
    const missing = [...new Set(literals)].filter(text => !(text in map));
    assert.deepEqual(missing, []);
  });
}
