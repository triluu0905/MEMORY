import { expandButtonCalls } from './helpers/button-calls.mjs';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { isVietnamese } from './helpers/vietnamese.mjs';

// Every Vietnamese string a screen passes to t()/translateText() needs an English entry, or English users see Vietnamese.
const map = JSON.parse(
  await readFile(new URL('../src/lib/language-map.json', import.meta.url), 'utf8'),
);
// Same files as before the src split: the former top-level modules. workspace/, shell/ and flowchart/ were never scanned here.
const dirs = ['pages', 'lib', 'ui', 'chemicals', 'access'];
const files = (
  await Promise.all(
    dirs.map(async (d) =>
      (await readdir(new URL(`../src/${d}`, import.meta.url)))
        .filter((f) => f.endsWith('.ts'))
        .map((f) => `${d}/${f}`),
    ),
  )
)
  .flat()
  .concat('workspace/entry.ts');
for (const file of files) {
  test(`${file}: every translated string has an English entry`, async () => {
    const source = expandButtonCalls(
      await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8'),
    );
    const literals = [...source.matchAll(/\b(?:t|translateText)\('((?:[^'\\]|\\.)*)'\)/g)].map(
      (m) => m[1].replace(/\\'/g, "'"),
    );
    const missing = [...new Set(literals)].filter((text) => !(text in map));
    assert.deepEqual(missing, []);
  });
}

// Screens in workspace/, shell/ and flowchart/ build HTML strings that are translated node by node at render time, not through t().
// Check every whole text node (>text<) and every placeholder, title and aria-label written inside one string literal.
// Text joined from several pieces with + is not seen here: give it a pattern in i18n.ts.
const walk = async (dir) =>
  (
    await Promise.all(
      (await readdir(new URL(`../src/${dir}`, import.meta.url), { withFileTypes: true })).map(
        (f) => (f.isDirectory() ? walk(`${dir}/${f.name}`) : [`${dir}/${f.name}`]),
      ),
    )
  ).flat();
for (const dir of ['workspace', 'shell', 'flowchart']) {
  test(`${dir}/: every Vietnamese text node and label has an English entry`, async () => {
    const missing = new Set();
    for (const file of (await walk(dir)).filter((f) => f.endsWith('.ts'))) {
      const source = expandButtonCalls(
        await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8'),
      );
      for (const [, raw] of source.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
        const lit = raw.replace(/\\"/g, '"');
        const texts = [
          ...lit.matchAll(/>([^<>]+)</g),
          ...lit.matchAll(/(?:placeholder|title|aria-label)="([^"]+)"/g),
        ].map((m) => m[1].trim());
        for (const text of texts)
          if (isVietnamese(text) && !(text in map)) missing.add(`${file}: ${text}`);
      }
    }
    assert.deepEqual([...missing], []);
  });
}
