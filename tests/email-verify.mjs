import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';

// D-33: scrypt-v2 upgrade and email verification (N36, N38 to N42, N44). Disposable database only.
const sha = value => createHash('sha256').update(value).digest('hex');

test('email verification and password upgrade', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-ev-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const userIds = [];
  let server;
  try {
    const schema = await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8');
    await pool.query(schema);
    await pool.query(schema); // N44: running the schema twice changes nothing
    server = spawn(process.execPath, ['dist-server/server/server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploadDir, PORT: String(port), NODE_ENV: 'development' }, stdio: 'ignore' });
    let ready = false;
    for (let attempt = 0; attempt < 40 && !ready; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${server.exitCode}`);
      try { ready = (await fetch(`${base}/api/health`)).ok; } catch { await new Promise(resolve => setTimeout(resolve, 100)); }
    }
    assert.ok(ready);
    const call = async (path, method = 'GET', payload, cookie) => {
      const headers = cookie ? { cookie } : {};
      if (payload !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(base + path, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
      return { status: response.status, data: await response.json().catch(() => null), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    };
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const mail = label => `zz-${label}-${suffix}@example.test`;
    const user = async id => (await pool.query("SELECT *, (email_verified_at IS NOT NULL) AS verified FROM users WHERE id=$1", [id])).rows[0];
    const tokenRows = async id => (await pool.query('SELECT * FROM email_verification_tokens WHERE user_id=$1', [id])).rows;
    const give = async (id, token, email, interval = '1 hour') => pool.query(`INSERT INTO email_verification_tokens(token_hash,user_id,email,expires_at) VALUES($1,$2,$3, now() + interval '${interval}')`, [sha(token), id, email]);

    // N38 register stores a v2 hash, one pending token, and is not verified
    const email = mail('a');
    const a = await call('/api/register', 'POST', { name: 'A', email, password: 'strong-password-123' });
    assert.equal(a.status, 200);
    userIds.push(a.data.user.id);
    assert.equal(a.data.user.emailVerified, false);
    assert.equal((await user(a.data.user.id)).password_algo, 'scrypt-v2');
    const first = await tokenRows(a.data.user.id);
    assert.equal(first.length, 1);
    assert.equal(first[0].email, email);
    assert.equal((await call('/api/me', 'GET', undefined, a.cookie)).data.user.emailVerified, false);

    // Verification mail goes through the outbox, is sent at once, and its body (which holds the link) is blanked after sending
    let queued;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      queued = (await pool.query("SELECT status, body, recipient FROM email_outbox WHERE dedupe_key LIKE $1", [`verify:${a.data.user.id}:%`])).rows;
      if (queued[0]?.status === 'sent') break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(queued.length, 1);
    assert.equal(queued[0].status, 'sent');
    assert.equal(queued[0].recipient, email);
    assert.equal(queued[0].body, '', 'no live token stays in the outbox');

    // N41 sensitive actions are blocked until verified
    const blockedOrg = await call('/api/orgs', 'POST', { name: 'Lab', slug: `lab-${Date.now()}` }, a.cookie);
    assert.equal(blockedOrg.status, 403);
    assert.equal(blockedOrg.data.code, 'email_unverified');
    const blockedInvite = await call(`/api/workspaces/${a.data.user.id}/invitations`, 'POST', { email: mail('x'), role: 'editor' }, a.cookie);
    assert.equal(blockedInvite.status, 403);
    assert.equal(blockedInvite.data.code, 'email_unverified');
    assert.equal((await call('/api/me', 'GET', undefined, a.cookie)).status, 200, 'login and normal use stay open');

    // N40 resend: too soon is 429, after the interval it replaces the token
    const soon = await call('/api/resend-verification', 'POST', {}, a.cookie);
    assert.equal(soon.status, 429);
    assert.ok(soon.data.retryAfterSeconds > 0);
    assert.equal((await call('/api/resend-verification', 'POST', {})).status, 401);
    await pool.query("UPDATE email_verification_tokens SET created_at = now() - interval '2 minutes' WHERE user_id=$1", [a.data.user.id]);
    const again = await call('/api/resend-verification', 'POST', {}, a.cookie);
    assert.equal(again.status, 200);
    const second = await tokenRows(a.data.user.id);
    assert.equal(second.length, 1);
    assert.notEqual(second[0].token_hash, first[0].token_hash, 'old link is replaced');

    // N39 verify: bad, expired, wrong-email tokens fail; a good one works once
    assert.equal((await call('/api/verify-email', 'POST', { token: 'nope' })).status, 400);
    assert.equal((await call('/api/verify-email', 'POST', {})).status, 400);
    assert.equal((await call('/api/verify-email', 'POST', { token: 'x'.repeat(300) })).status, 400);
    await pool.query('DELETE FROM email_verification_tokens WHERE user_id=$1', [a.data.user.id]);
    await give(a.data.user.id, `expired-${suffix}`, email, '-1 minute');
    assert.equal((await call('/api/verify-email', 'POST', { token: `expired-${suffix}` })).status, 400);
    await give(a.data.user.id, `other-mail-${suffix}`, mail('changed'));
    assert.equal((await call('/api/verify-email', 'POST', { token: `other-mail-${suffix}` })).status, 400, 'token is bound to the address it was sent to');
    assert.equal((await user(a.data.user.id)).verified, false);
    await give(a.data.user.id, `good-${suffix}`, email);
    assert.equal((await call('/api/verify-email', 'POST', { token: `good-${suffix}` })).status, 200);
    assert.equal((await user(a.data.user.id)).verified, true);
    assert.equal((await tokenRows(a.data.user.id)).length, 0, 'tokens are removed after use');
    assert.equal((await call('/api/verify-email', 'POST', { token: `good-${suffix}` })).status, 400, 'one use only');
    assert.equal((await call('/api/me', 'GET', undefined, a.cookie)).data.user.emailVerified, true);

    // N40 already verified, and N41 unblocked
    const done = await call('/api/resend-verification', 'POST', {}, a.cookie);
    assert.equal(done.status, 200);
    assert.equal(done.data.alreadyVerified, true);
    assert.notEqual((await call(`/api/workspaces/${a.data.user.id}/invitations`, 'POST', { email: mail('y'), role: 'editor' }, a.cookie)).status, 403);

    // N36 a legacy v1 account logs in, then its stored hash is upgraded to v2
    const legacyEmail = mail('legacy');
    const salt = randomBytes(16).toString('hex');
    const legacyHash = scryptSync('legacy-password-12', salt, 64).toString('hex');
    const inserted = await pool.query("INSERT INTO users(id,email,name,password_salt,password_hash,password_algo) VALUES(gen_random_uuid(),$1,'Legacy',$2,$3,'scrypt-v1') RETURNING id", [legacyEmail, salt, legacyHash]);
    userIds.push(inserted.rows[0].id);
    assert.equal((await call('/api/login', 'POST', { identifier: legacyEmail, password: 'wrong-password-12' })).status, 401);
    assert.equal((await user(inserted.rows[0].id)).password_algo, 'scrypt-v1', 'a wrong password changes nothing');
    const login = await call('/api/login', 'POST', { identifier: legacyEmail, password: 'legacy-password-12' });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.emailVerified, false, 'old accounts are not pre-verified (N44)');
    const upgraded = await user(inserted.rows[0].id);
    assert.equal(upgraded.password_algo, 'scrypt-v2');
    assert.notEqual(upgraded.password_hash, legacyHash);
    assert.equal((await call('/api/login', 'POST', { identifier: legacyEmail, password: 'legacy-password-12' })).status, 200, 'login works after the upgrade');

    // N42 reset password proves the mailbox and marks the account verified
    const resetId = inserted.rows[0].id;
    const resetToken = `reset-${suffix}`;
    await pool.query("INSERT INTO password_reset_tokens(token_hash,user_id,expires_at) VALUES($1,$2, now() + interval '1 hour')", [sha(resetToken), resetId]);
    assert.equal((await call('/api/reset-password', 'POST', { token: resetToken, password: 'changed-password-456' })).status, 200);
    assert.equal((await user(resetId)).verified, true);
    assert.equal((await call('/api/login', 'POST', { identifier: legacyEmail, password: 'changed-password-456' })).status, 200);

    // Forgot password goes through the outbox too: queued with the user, sent at once, body blanked, old pending mail replaced
    assert.equal((await call('/api/forgot-password', 'POST', { email: legacyEmail })).status, 202);
    let resetMail;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      resetMail = (await pool.query("SELECT status, body FROM email_outbox WHERE dedupe_key LIKE $1", [`reset:${resetId}:%`])).rows;
      if (resetMail[0]?.status === 'sent') break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(resetMail.length, 1);
    assert.equal(resetMail[0].status, 'sent');
    assert.equal(resetMail[0].body, '', 'no live reset link stays in the outbox');
    assert.equal((await call('/api/forgot-password', 'POST', { email: `nobody-${suffix}@example.test` })).status, 202, 'unknown address looks the same');

    // Admin sees failed mail, can resend one that still has a body, and can dismiss one whose link was blanked
    const failedId = randomUUID();
    const blankedId = randomUUID();
    await pool.query("INSERT INTO email_outbox(id,dedupe_key,recipient,subject,body,status,attempts,last_error) VALUES($1,$2,$3,'Plain mail','Hello','failed',5,'smtp down'),($4,$5,$3,'Reset','', 'failed',5,'smtp down')", [failedId, `test-failed:${suffix}`, email, blankedId, `reset:${a.data.user.id}:blank-${suffix}`]);
    assert.equal((await call('/api/admin/mail-failed', 'GET', undefined, a.cookie)).status, 404, 'a normal user cannot see the admin area');
    await pool.query('UPDATE users SET is_system_admin=true WHERE id=$1', [a.data.user.id]);
    const listed = (await call('/api/admin/mail-failed', 'GET', undefined, a.cookie)).data.mail;
    assert.equal(listed.find(m => m.id === failedId).resendable, true);
    assert.equal(listed.find(m => m.id === blankedId).resendable, false);
    assert.equal((await call(`/api/admin/mail/${blankedId}/resend`, 'POST', {}, a.cookie)).status, 409, 'a blanked mail cannot be resent');
    assert.equal((await call(`/api/admin/mail/${failedId}/resend`, 'POST', {}, a.cookie)).status, 200);
    assert.equal((await pool.query('SELECT status FROM email_outbox WHERE id=$1', [failedId])).rows[0].status === 'failed', false, 'resent mail leaves the failed list');
    assert.equal((await call(`/api/admin/mail/${failedId}/resend`, 'POST', {}, a.cookie)).status, 409, 'cannot resend twice');
    assert.equal((await call(`/api/admin/mail/${blankedId}/dismiss`, 'POST', {}, a.cookie)).status, 200);
    assert.equal((await pool.query('SELECT 1 FROM email_outbox WHERE id=$1', [blankedId])).rowCount, 0);
    const log = (await call('/api/admin/audit', 'GET', undefined, a.cookie)).data.audit.map(row => row.action);
    assert.ok(log.includes('mail_resent') && log.includes('mail_dismissed'));
  } finally {
    server?.kill();
    await pool.query("DELETE FROM email_outbox WHERE recipient LIKE 'zz-%@example.test'").catch(() => undefined);
    if (userIds.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]);
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
