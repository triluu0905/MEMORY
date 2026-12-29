import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { withTransaction } from '../dist-server/server/db.js';
import { slugifyName } from '../dist-server/server/workspace-slug.js';

/** A pool that records what it is asked. `failOn` lists the statements that throw. */
function fakePool(failOn = {}) {
  const calls = [];
  const client = {
    query: async (sql) => {
      calls.push(sql);
      if (failOn[sql]) throw new Error(failOn[sql]);
    },
    release: () => calls.push('release'),
  };
  return { calls, connect: async () => client };
}

test('withTransaction commits, returns the result and frees the connection', async () => {
  const pool = fakePool();
  assert.equal(await withTransaction(pool, async (client) => (await client.query('work'), 7)), 7);
  assert.deepEqual(pool.calls, ['BEGIN', 'work', 'COMMIT', 'release']);
});

test('withTransaction reports the first error even when ROLLBACK fails too', async () => {
  const pool = fakePool({ work: 'real cause', ROLLBACK: 'connection lost' });
  await assert.rejects(
    withTransaction(pool, (client) => client.query('work')),
    /real cause/,
  );
  assert.deepEqual(pool.calls, ['BEGIN', 'work', 'ROLLBACK', 'release']);
});

test('a workspace slug keeps Đ, has 3 to 36 characters and avoids reserved words', () => {
  assert.equal(slugifyName('Đo độ nhớt'), 'do-do-nhot');
  assert.equal(slugifyName('!!'), 'workspace-ws');
  assert.equal(slugifyName('Settings'), 'settings-ws');
  assert.equal(slugifyName('a'.repeat(35) + ' bcd'), 'a'.repeat(35));
});

// Five places once wrote their own BEGIN/ROLLBACK, and three could hide the real error (2026-12-29).
const OWNERS = [
  [/['"`](BEGIN|COMMIT|ROLLBACK)['"`]/, 'db.ts', 'use withTransaction from server/db.ts'],
  [
    /INSERT INTO organization_activities/,
    'activity.ts',
    'use recordActivity from server/activity.ts',
  ],
  [
    /\b(function|const) (plain|isObject|bad)\b\s*(=\s*)?\(|\btype Result</,
    'input.ts',
    'import from server/input.ts',
  ],
];
test('no server file writes its own copy of a shared helper', async () => {
  const dir = new URL('../server/', import.meta.url);
  const found = [];
  for (const file of (await readdir(dir, { recursive: true })).sort()) {
    if (!file.endsWith('.ts')) continue;
    const lines = (await readFile(new URL(file, dir), 'utf8')).split('\n');
    for (const [own, owner, hint] of OWNERS)
      if (file !== owner)
        lines.forEach((line, i) => {
          if (own.test(line)) found.push(`server/${file}:${i + 1} ${hint}`);
        });
  }
  assert.deepEqual(found, []);
});
