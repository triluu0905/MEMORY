import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { seedSharedChemicals } from '../dist-server/server/chemical-seed.js';

// specs/chemical-master/ACCEPTANCE.md B2. Runs against TEST_DATABASE_URL (never the real database).
test('B2 seed loader: twice gives no duplicates, edited rows update by seedKey, removed rows stay', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const dir = await mkdtemp(join(tmpdir(), 'memory-seed-'));
  const file = join(dir, 'seed.json');
  const tag = `seedtest-${Date.now()}`;
  const write = rows => writeFile(file, JSON.stringify({ source: 'test source', columns: ['seedKey', 'formula', 'nameEn', 'cas', 'synonyms'], rows }));
  const mine = () => pool.query("SELECT seed_key, formula, name_en, cas, synonyms FROM chemicals WHERE organization_id IS NULL AND seed_key LIKE $1 ORDER BY seed_key", [`${tag}-%`]);
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    const rows = [[`${tag}-a`, 'ZzA', 'Test alpha', '7647-14-5', ['one']], [`${tag}-b`, 'ZzB', 'Test beta', '', []]];
    await write(rows);
    assert.deepEqual(await seedSharedChemicals(pool, file), { total: 2, inserted: 2, updated: 0, unchanged: 0 });
    assert.deepEqual(await seedSharedChemicals(pool, file), { total: 2, inserted: 0, updated: 0, unchanged: 2 });
    assert.equal((await mine()).rowCount, 2, 'second run created duplicates');

    rows[0][2] = 'Test alpha renamed';
    await write(rows);
    assert.deepEqual(await seedSharedChemicals(pool, file), { total: 2, inserted: 0, updated: 1, unchanged: 1 });
    assert.equal((await mine()).rows[0].name_en, 'Test alpha renamed');

    await write([rows[1]]);
    await seedSharedChemicals(pool, file);
    assert.equal((await mine()).rowCount, 2, 'a row removed from the file must stay in the database');

    await write([[`${tag}-c`, 'ZzC', 'Test gamma', '7647-14-6', []]]);
    await assert.rejects(seedSharedChemicals(pool, file), /bad CAS/);
    assert.equal((await mine()).rowCount, 2, 'a bad file must change nothing');
  } finally {
    await pool.query("DELETE FROM chemicals WHERE organization_id IS NULL AND seed_key LIKE $1", [`${tag}-%`]);
    await pool.end();
    await rm(dir, { recursive: true, force: true });
  }
});
