import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

// A test file that no script names never runs. New file: add it to test:unit (no database) or test:db.
const RUN_BY = ['test:unit', 'test:db', 'posttest:db'];
// These need the app running, so they have their own scripts.
const BY_HAND = ['ui-density.mjs', 'ui-clipped.mjs', 'ui-language.mjs'];

test('every test file is run by a script', async () => {
  const { scripts } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const named = new Set(RUN_BY.flatMap(name => (scripts[name] ?? '').split(/\s+/)));
  const files = await readdir(new URL('.', import.meta.url));
  const missed = files.filter(f => f.endsWith('.mjs') && !BY_HAND.includes(f) && !named.has(`tests/${f}`));
  assert.deepEqual(missed, [], 'add these to test:unit or test:db in package.json');
});
