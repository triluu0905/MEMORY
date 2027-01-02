import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { signedOut } from '../dist-server/src/shell/logout.js';

const failing = (status) => () => Promise.reject(Object.assign(new Error('no'), { status }));

test('signed out only when the server ended the session or has none', async () => {
  assert.equal(await signedOut(() => Promise.resolve()), true);
  assert.equal(await signedOut(failing(401)), true);
  assert.equal(await signedOut(failing(500)), false);
  assert.equal(await signedOut(failing(403)), false);
  // No connection: the request helper has no server status to give.
  assert.equal(await signedOut(() => Promise.reject(new TypeError('Failed to fetch'))), false);
});

test('the sidebar of the standalone pages leaves only after that check', () => {
  const source = readFileSync(new URL('../src/shell/page-sidebar.ts', import.meta.url), 'utf8');
  assert.match(source, /signedOut\(\(\) => auth\.logout\(\)\)/);
  assert.doesNotMatch(source, /\.finally\([\s\S]{0,80}login\.html/);
});
