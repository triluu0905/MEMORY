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
  for (const bad of ['javascript:alert(1)', 'data:text/html;base64,AAAA', 'https://evil.test/x.png', 'data:image/svg+xml;base64,AAAA']) {
    assert.equal(validateWorkspace(doc(bad)).ok, false, bad);
  }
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
