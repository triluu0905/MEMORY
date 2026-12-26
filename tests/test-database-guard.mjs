import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { checkTestDatabaseUrl } from './helpers/test-database.mjs';

// specs/project-rows/TECH.md step 1: a suite must never write to the database the app uses.
// Only addresses are compared here; nothing connects.
const at = (host, db) => `postgres://u:p@${host}/${db}`;
const app = at('127.0.0.1:5432', 'memory');

test('accepts a disposable database', () => {
  for (const url of [at('127.0.0.1:55432', 'memory_test'), at('127.0.0.1:5432', 'memory_test'), at('localhost', 'test-14')])
    assert.equal(checkTestDatabaseUrl(url, [app]), url);
});

test('refuses a missing address and a name without the word test', () => {
  assert.throws(() => checkTestDatabaseUrl(undefined, []), /Set TEST_DATABASE_URL/);
  for (const db of ['memory', 'latest', 'contest', 't', 'postgres'])
    assert.throws(() => checkTestDatabaseUrl(at('127.0.0.1:55432', db), []), /must contain the word/, db);
});

test('a test word outside the database name does not count', () => {
  assert.throws(() => checkTestDatabaseUrl('postgres://test:test@test:5432/memory?application_name=test', []), /must contain the word/);
});

test('refuses the app database however the address is written', () => {
  const same = at('127.0.0.1:5432', 'memory_test');
  for (const url of [same, at('localhost:5432', 'memory_test'), at('localhost', 'memory_test'), 'postgres://other@[::1]:5432/memory_test'])
    assert.throws(() => checkTestDatabaseUrl(url, [same]), /the app uses this database/, url);
});

test('every suite reads the address through the guard', () => {
  const dir = new URL('.', import.meta.url);
  const direct = readdirSync(dir).filter(
    (f) => f.endsWith('.mjs') && f !== 'test-database-guard.mjs' && readFileSync(new URL(f, dir), 'utf8').includes('process.env.TEST_DATABASE_URL'),
  );
  assert.deepEqual(direct, []);
});
