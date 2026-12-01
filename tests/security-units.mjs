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
