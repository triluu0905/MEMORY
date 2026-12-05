import assert from 'node:assert/strict';
import test from 'node:test';
import { checkMailer } from '../dist-server/server/mailer.js';

const logger = () => { const lines = { info: [], error: [] }; return { lines, log: { info: m => lines.info.push(m), error: m => lines.error.push(m) } }; };

test('startup mail check reports success, failure and missing configuration without throwing', async () => {
  const ok = logger();
  assert.equal(await checkMailer({ configured: true, send: async () => {}, verify: async () => {} }, ok.log), true);
  assert.equal(ok.lines.error.length, 0);

  const bad = logger();
  assert.equal(await checkMailer({ configured: true, send: async () => {}, verify: async () => { throw new Error('Invalid login: 535'); } }, bad.log), false);
  assert.match(bad.lines.error[0], /FAILED.*Invalid login: 535/);

  const none = logger();
  assert.equal(await checkMailer({ configured: false, send: async () => {}, verify: async () => { throw new Error('must not be called'); } }, none.log), false);
  assert.equal(none.lines.error.length, 0);
  assert.match(none.lines.info[0], /not configured/);
});
