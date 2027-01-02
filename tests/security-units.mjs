import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { validateWorkspace } from '../dist-server/server/workspace-validate.js';

test('N30 workspace identifiers must be plain tokens', () => {
  assert.equal(validateWorkspace({ projects: [{ id: 'ab12cd3', status: 'done', samples: [{ id: 's-1', steps: [{ id: 'x_2' }] }] }], charts: [{ id: 'c1', project: '', tpl: 'xy' }] }).ok, true);
  for (const bad of ['a"b', '<img>', 'a b', 'a'.repeat(65), 'a;b']) {
    assert.equal(validateWorkspace({ projects: [{ id: bad }], charts: [] }).ok, false, bad);
  }
  assert.equal(validateWorkspace({ projects: [{ id: 5 }], charts: [] }).ok, false);
  assert.equal(validateWorkspace({ projects: [{ sampleId: '"><x' }], charts: [] }).ok, false);
});

test('N31 image sources allow only data images and own files', () => {
  const doc = src => ({ projects: [], charts: [{ images: [{ src }] }] });
  assert.equal(validateWorkspace(doc('data:image/jpeg;base64,AAAA')).ok, true);
  assert.equal(validateWorkspace(doc('')).ok, true);
  // The upload client stores images as /api/files/<id>?view=1; refusing it blocks every later save.
  assert.equal(validateWorkspace(doc('/api/files/abc_1?view=1')).ok, true);
  assert.equal(validateWorkspace(doc('/api/files/abc_1?view=1&x=<y>')).ok, false);
  for (const bad of ['javascript:alert(1)', 'data:text/html;base64,AAAA', 'https://evil.test/x.png', 'data:image/svg+xml;base64,AAAA']) {
    assert.equal(validateWorkspace(doc(bad)).ok, false, bad);
  }
});

test('N32 step colors must be hex values', () => {
  const doc = color => ({ projects: [{ id: 'p1', processes: [{ id: 'q1', steps: [{ id: 's1', color }] }] }], charts: [] });
  for (const good of ['#2f7f74', '#B7791F', '', undefined]) assert.equal(validateWorkspace(doc(good)).ok, true, String(good));
  for (const bad of ['red', '#fff', 'url(x)', '#12345g', 5, '"><x']) assert.equal(validateWorkspace(doc(bad)).ok, false, String(bad));
});

test('N33 deep or huge documents are refused', () => {
  let deep = {};
  for (let i = 0; i < 40; i += 1) deep = { a: deep };
  assert.equal(validateWorkspace({ projects: [deep], charts: [] }).ok, false);
});

test('N34 outside development the server refuses to start without safe settings', async () => {
  const run = env => new Promise(resolve => {
    const child = spawn(process.execPath, ['dist-server/server/server.js'], { cwd: new URL('..', import.meta.url), env: { PATH: process.env.PATH, ...env }, stdio: 'ignore' });
    const timer = setTimeout(() => { child.kill(); resolve('running'); }, 3000);
    child.on('exit', code => { clearTimeout(timer); resolve(code); });
  });
  const base = { DATABASE_URL: 'postgres://x:x@127.0.0.1:1/x', PORT: String(26000 + Math.floor(Math.random() * 3000)) };
  assert.notEqual(await run({ ...base }), 'running');
  assert.notEqual(await run({ ...base, NODE_ENV: 'production', APP_ORIGIN: 'http://example.test', SMTP_HOST: 'h', MAIL_FROM: 'a@b.c' }), 'running');
});

test('N32 process note and source file name are bounded strings', () => {
  const doc = process => ({ projects: [{ id: 'p1', processes: [process] }], charts: [] });
  assert.equal(validateWorkspace(doc({ id: 'a', steps: [], note: 'x'.repeat(4000), srcName: 'f.docx' })).ok, true);
  for (const bad of [{ note: 'x'.repeat(4001) }, { note: 5 }, { srcName: 'f'.repeat(201) }, { srcName: 5 }]) {
    assert.equal(validateWorkspace(doc({ id: 'a', steps: [], ...bad })).ok, false, JSON.stringify(bad).slice(0, 40));
  }
});

import { ownerChangeProblem, stepOwners } from '../dist-server/server/step-owners.js';

const ws = (steps, children = []) => ({ projects: [{ id: 'p1', processes: [{ id: 'q1', steps }], children }], charts: [] });

test('FR-PC-07 step owner changes are detected on the server', () => {
  const before = ws([{ id: 's1', ownerId: 'u1' }, { id: 's2', ownerId: null }], [{ id: 'p2', processes: [{ id: 'q2', steps: [{ id: 's3', ownerId: 'u2' }] }] }]);
  assert.equal(stepOwners(before.projects).size, 3);
  assert.equal(ownerChangeProblem(before, before), null);
  assert.ok(ownerChangeProblem(before, ws([{ id: 's1', ownerId: 'u9' }, { id: 's2', ownerId: null }])), 'reassign');
  assert.ok(ownerChangeProblem(before, ws([{ id: 's1', ownerId: 'u1' }, { id: 's2', ownerId: 'u1' }])), 'assign unassigned');
  assert.ok(ownerChangeProblem(before, ws([{ id: 's1', ownerId: null }, { id: 's2', ownerId: null }])), 'clear owner');
  assert.ok(ownerChangeProblem(before, ws([{ id: 's1', ownerId: 'u1' }, { id: 's2' }, { id: 'new', ownerId: 'u1' }])), 'new step with owner');
  assert.ok(ownerChangeProblem(before, { projects: [{ id: 'p1', processes: [], children: [{ id: 'p2', processes: [{ id: 'q2', steps: [{ id: 's3', ownerId: 'u7' }] }] }] }], charts: [] }), 'nested');
  assert.equal(ownerChangeProblem(before, ws([{ id: 's2', ownerId: null }, { id: 'new', ownerId: null }])), null, 'delete and add unassigned');
  assert.equal(ownerChangeProblem(null, ws([{ id: 'a', ownerId: null }])), null, 'first save');
});

import { randomBytes, scryptSync } from 'node:crypto';
import { CURRENT_ALGO, hashPassword, verifyPassword } from '../dist-server/server/security.js';

test('N35 new passwords use scrypt-v2 and verify without a rehash', async () => {
  const stored = await hashPassword('correct horse battery');
  assert.equal(stored.algo, 'scrypt-v2');
  assert.equal(CURRENT_ALGO, 'scrypt-v2');
  const row = { password_salt: stored.salt, password_hash: stored.hash, password_algo: stored.algo };
  assert.deepEqual(await verifyPassword('correct horse battery', row), { ok: true, rehash: false });
  assert.deepEqual(await verifyPassword('wrong horse battery', row), { ok: false, rehash: false });
  const many = await Promise.all(Array.from({ length: 5 }, () => hashPassword('parallel-password-12')));
  assert.equal(new Set(many.map(item => item.salt)).size, 5, 'each hash has its own salt');
});

test('N36 legacy v1 hashes still verify and ask for an upgrade', async () => {
  const salt = randomBytes(16).toString('hex');
  const legacy = { password_salt: salt, password_hash: scryptSync('legacy-password-12', salt, 64).toString('hex'), password_algo: 'scrypt-v1' };
  assert.deepEqual(await verifyPassword('legacy-password-12', legacy), { ok: true, rehash: true });
  assert.deepEqual(await verifyPassword('legacy-password-99', legacy), { ok: false, rehash: false });
  const noAlgo = { password_salt: salt, password_hash: legacy.password_hash };
  assert.equal((await verifyPassword('legacy-password-12', noAlgo)).ok, false, 'a missing algorithm fails closed');
});

test('N37 an unknown account does the same hash work and fails', async () => {
  const time = async fn => { const start = process.hrtime.bigint(); const result = await fn(); return { result, ms: Number(process.hrtime.bigint() - start) / 1e6 }; };
  const stored = await hashPassword('known-password-123');
  const row = { password_salt: stored.salt, password_hash: stored.hash, password_algo: stored.algo };
  const unknown = await time(() => verifyPassword('anything-at-all-1', null));
  const wrong = await time(() => verifyPassword('anything-at-all-1', row));
  assert.deepEqual(unknown.result, { ok: false, rehash: false });
  assert.ok(unknown.ms > wrong.ms / 3, `unknown ${unknown.ms}ms vs wrong ${wrong.ms}ms: unknown must not skip the hash`);
});

test('the device list names browser and system, and nothing else', async () => {
  const { deviceName } = await import('../dist-server/server/device.js');
  const web = (os, rest) => `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) ${rest}`;
  const cases = [
    [web('Windows NT 10.0; Win64; x64', 'Chrome/131.0.0.0 Safari/537.36'), 'Chrome, Windows'],
    [web('Windows NT 10.0; Win64; x64', 'Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'), 'Edge, Windows'],
    [web('Macintosh; Intel Mac OS X 10_15_7', 'Version/18.1 Safari/605.1.15'), 'Safari, macOS'],
    [web('iPhone; CPU iPhone OS 18_1 like Mac OS X', 'Version/18.1 Mobile/15E148 Safari/604.1'), 'Safari, iPhone'],
    [web('iPhone; CPU iPhone OS 18_1 like Mac OS X', 'CriOS/131.0 Mobile/15E148 Safari/604.1'), 'Chrome, iPhone'],
    [web('Linux; Android 14; SM-S911B', 'SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36'), 'Samsung Internet, Android'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0', 'Firefox, Linux'],
    ['<img src=x onerror=alert(1)>', ''],
    [undefined, ''],
  ];
  for (const [agent, name] of cases) assert.equal(deviceName(agent), name, String(agent));
});
