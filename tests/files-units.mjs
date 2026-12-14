// Download of an attachment whose database row outlived the stored file (database-only restore, wrong UPLOAD_DIR).
// Before the fix this stopped the whole server; now it is a 404 for that one request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileRoutes } from '../dist-server/server/routes/files.js';
import { DiskFileStore } from '../dist-server/server/file-store.js';
import { match } from '../dist-server/server/routes/route.js';

const MISSING = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PRESENT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

test('a missing stored file answers 404 and the server keeps serving', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'memory-files-'));
  await writeFile(join(dir, 'present'), 'hello');
  const rows = { [MISSING]: 'missing', [PRESENT]: 'present' };
  const deps = {
    files: new DiskFileStore(dir),
    access: { forRequest: async () => ({ ownerId: 'owner', role: 'owner' }) },
    repos: { attachments: { find: async id => rows[id] ? { id, name: 'a.txt', mime: 'text/plain', size_bytes: 5, stored_name: rows[id] } : null } }
  };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://test');
    const hit = match(fileRoutes, 'GET', url.pathname);
    await hit.route.handler({ req, res, url, deps, account: { id: 'user' } }, hit.m);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/files/`;
  const originalError = console.error; console.error = () => {};
  try {
    const missing = await fetch(base + MISSING);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).code, 'file_missing');
    const present = await fetch(base + PRESENT);
    assert.equal(present.status, 200);
    assert.equal(await present.text(), 'hello');
  } finally { console.error = originalError; server.close(); }
});
