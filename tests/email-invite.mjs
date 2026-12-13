import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { INVITE_LIMITS, checkMailLimits, checkResend, maskEmail } from '../dist-server/server/invitation-limits.js';

// D-28: email invitations for personal workspaces (E1 to E17, E19). Disposable database only.
test('limits are pure and read from one place (E4 to E8, E12)', () => {
  const now = 10_000_000_000;
  const mins = n => now - n * 60_000;
  assert.equal(checkMailLimits(now, { workspace: [], inviter: [], recipient: [] }), null);
  const full = Array.from({ length: INVITE_LIMITS.perWorkspaceHour }, (_, i) => mins(i + 1));
  const hit = checkMailLimits(now, { workspace: full, inviter: [], recipient: [] });
  assert.equal(hit.reason, 'workspace_hour');
  assert.equal(hit.retryAfterSeconds, 60 * (60 - INVITE_LIMITS.perWorkspaceHour) , 'oldest mail is 20 min old, leaves in 40 min');
  assert.equal(checkMailLimits(now, { workspace: [], inviter: [], recipient: [mins(1), mins(2), mins(3)] }).reason, 'recipient_day');
  assert.equal(checkResend(now, mins(1), 0).reason, 'resend_wait');
  assert.equal(checkResend(now, mins(11), 0), null);
  assert.equal(checkResend(now, mins(11), INVITE_LIMITS.resendMax).reason, 'resend_max');
  assert.equal(maskEmail('alice@lab.edu'), 'a***@lab.edu');
});

test('email invitation flow', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-ei-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const userIds = [];
  let server;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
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
    const person = async (label, name = label) => {
      const r = await call('/api/register', 'POST', { name, email: mail(label), password: 'strong-password-123' });
      assert.equal(r.status, 200);
      userIds.push(r.data.user.id);
      await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [r.data.user.id]); // D-33
      return { id: r.data.user.id, cookie: r.cookie, email: mail(label) };
    };
    const owner = await person('owner', 'Owner <b>x</b>'), other = await person('other'), bob = await person('bob'), eve = await person('eve'), owner2 = await person('owner2');
    const inv = (who, ws, payload) => call(`/api/workspaces/${ws.id}/invitations`, 'POST', payload, who.cookie);
    // Invitation mails only: registering an account also queues a verification mail to the same address.
    const outbox = async email => (await pool.query("SELECT * FROM email_outbox WHERE recipient=$1 AND dedupe_key LIKE 'wsinv:%'", [email])).rows;

    // E1 validation, E10 owner only
    assert.equal((await inv(owner, owner, { email: 'nope', role: 'editor' })).status, 400);
    assert.equal((await inv(owner, owner, { email: mail('x1'), role: 'admin' })).status, 400);
    assert.equal((await inv(owner, owner, { email: mail('x1'), role: 'editor', message: 'a'.repeat(501) })).status, 400);
    assert.equal((await inv(other, owner, { email: mail('x1'), role: 'editor' })).status, 403);

    // E2 / E3 / E19: notify on queues one mail in the same step; notify off queues none
    const withMail = await inv(owner, owner, { email: mail('bob'), role: 'viewer', notify: true, message: 'hi <script>x</script>' });
    assert.equal(withMail.status, 201); assert.equal(withMail.data.mailed, true); assert.ok(withMail.data.token);
    const rows = await outbox(mail('bob'));
    assert.equal(rows.length, 1);
    assert.ok(rows[0].body.includes('hi <script>x</script>'), 'plain text mail keeps the message as typed');
    assert.ok(rows[0].body.includes(withMail.data.token));
    const silent = await inv(owner, owner, { email: mail('quiet'), role: 'editor', notify: false });
    assert.equal(silent.status, 201); assert.equal(silent.data.mailed, false);
    assert.equal((await outbox(mail('quiet'))).length, 0);

    // E11 one open invitation per email: new one revokes the old one
    const second = await inv(owner, owner, { email: mail('quiet'), role: 'viewer', notify: false });
    assert.equal((await call('/api/invitations/preview', 'POST', { token: silent.data.token }, bob.cookie)).status, 404);
    const list = (await call(`/api/workspaces/${owner.id}/invitations`, 'GET', undefined, owner.cookie)).data.invitations;
    assert.equal(list.filter(i => i.email === mail('quiet')).length, 1);

    // E16 preview and decline need sign-in; never return the token or other emails
    assert.equal((await call('/api/invitations/preview', 'POST', { token: withMail.data.token })).status, 401);
    const wrong = await call('/api/invitations/preview', 'POST', { token: withMail.data.token }, eve.cookie);
    assert.equal(wrong.status, 200); assert.equal(wrong.data.emailMatches, false);
    assert.equal(wrong.data.invitedEmailMasked, maskEmail(mail('bob')));
    assert.ok(!JSON.stringify(wrong.data).includes(withMail.data.token)); assert.ok(!JSON.stringify(wrong.data).includes(mail('bob')));
    assert.equal((await call('/api/invitations/decline', 'POST', { token: withMail.data.token }, eve.cookie)).status, 403);
    assert.equal((await call('/api/invitations/accept', 'POST', { token: withMail.data.token }, eve.cookie)).status, 403);

    // E13 right person: preview, then accept
    const right = await call('/api/invitations/preview', 'POST', { token: withMail.data.token }, bob.cookie);
    assert.equal(right.data.emailMatches, true); assert.equal(right.data.role, 'viewer');
    assert.equal((await call('/api/invitations/accept', 'POST', { token: withMail.data.token }, bob.cookie)).status, 200);
    // E15 used link
    assert.equal((await call('/api/invitations/preview', 'POST', { token: withMail.data.token }, bob.cookie)).status, 404);

    // decline revokes
    const toDecline = await inv(owner, owner, { email: other.email, role: 'editor', notify: false });
    assert.equal((await call('/api/invitations/decline', 'POST', { token: toDecline.data.token }, other.cookie)).status, 200);
    assert.equal((await call('/api/invitations/accept', 'POST', { token: toDecline.data.token }, other.cookie)).status, 404);

    // E15 expired
    const expiring = await inv(owner, owner, { email: other.email, role: 'editor', notify: false });
    await pool.query("UPDATE workspace_invitations SET expires_at=now()-interval '1 minute' WHERE id=$1", [expiring.data.id]);
    assert.equal((await call('/api/invitations/preview', 'POST', { token: expiring.data.token }, other.cookie)).status, 404);

    // E8 resend rules; new link invalidates the old one; revoke
    const r0 = await inv(owner, owner, { email: mail('r'), role: 'editor', notify: true });
    const resendUrl = `/api/workspaces/${owner.id}/invitations/${r0.data.id}/resend`;
    const tooSoon = await call(resendUrl, 'POST', undefined, owner.cookie);
    assert.equal(tooSoon.status, 429); assert.equal(tooSoon.data.reason, 'resend_wait'); assert.ok(tooSoon.data.retryAfterSeconds > 0);
    assert.equal((await call(resendUrl, 'POST', undefined, other.cookie)).status, 403);
    let lastToken = r0.data.token;
    for (let i = 1; i <= INVITE_LIMITS.resendMax; i += 1) {
      await pool.query("UPDATE workspace_invitations SET last_mail_at=now()-interval '11 minutes' WHERE id=$1", [r0.data.id]);
      await pool.query("UPDATE email_outbox SET created_at=now()-interval '2 days' WHERE recipient=$1", [mail('r')]); // keep the 3-per-day recipient rule out of this check
      const again = await call(resendUrl, 'POST', undefined, owner.cookie);
      assert.equal(again.status, 201, `resend ${i}`);
      assert.equal((await call('/api/invitations/preview', 'POST', { token: lastToken }, eve.cookie)).status, 404, 'old link is dead');
      lastToken = again.data.token;
      assert.equal((await call('/api/invitations/preview', 'POST', { token: lastToken }, eve.cookie)).status, 200);
    }
    await pool.query("UPDATE workspace_invitations SET last_mail_at=now()-interval '11 minutes' WHERE id=$1", [r0.data.id]);
    assert.equal((await call(resendUrl, 'POST', undefined, owner.cookie)).data.reason, 'resend_max');
    assert.equal((await call(`/api/workspaces/${owner.id}/invitations/${r0.data.id}`, 'DELETE', undefined, other.cookie)).status, 403);
    assert.equal((await call(`/api/workspaces/${owner.id}/invitations/${r0.data.id}`, 'DELETE', undefined, owner.cookie)).status, 200);
    assert.equal((await call('/api/invitations/preview', 'POST', { token: lastToken }, eve.cookie)).status, 404, 'revoked');

    // E7 recipient limit: 3 per day across workspaces; E4 notify off does not count
    const target = mail('target');
    for (let i = 0; i < INVITE_LIMITS.perRecipientDay; i += 1) assert.equal((await inv(i % 2 ? owner2 : owner, i % 2 ? owner2 : owner, { email: target, role: 'viewer', notify: true })).status, 201);
    const blocked = await inv(owner, owner, { email: target, role: 'viewer', notify: true });
    assert.equal(blocked.status, 429); assert.equal(blocked.data.reason, 'recipient_day'); assert.ok(blocked.data.retryAfterSeconds > 0);
    assert.equal((await inv(owner, owner, { email: target, role: 'viewer', notify: false })).status, 201, 'no mail, so no mail limit');

    // E5 workspace hour limit (fresh owner)
    const busy = await person('busy');
    let created = 0;
    for (let i = 0; i < INVITE_LIMITS.perWorkspaceHour; i += 1) { const r = await inv(busy, busy, { email: mail(`b${i}`), role: 'viewer', notify: true }); assert.equal(r.status, 201); created += 1; }
    const hour = await inv(busy, busy, { email: mail('bx'), role: 'viewer', notify: true });
    assert.equal(hour.status, 429); assert.ok(['workspace_hour', 'inviter_hour'].includes(hour.data.reason));

    // E9 open invitation cap counts even when notify is off
    const cap = await person('cap');
    for (let i = 0; i < INVITE_LIMITS.openPerWorkspace; i += 1) await pool.query("INSERT INTO workspace_invitations(id,workspace_owner_id,email,role,token_hash,invited_by,expires_at) VALUES(gen_random_uuid(),$1,$2,'viewer',$3,$1,now()+interval '7 days')", [cap.id, `zz-cap${i}-${suffix}@example.test`, `h${i}-${suffix}`]);
    const full = await inv(cap, cap, { email: mail('capx'), role: 'viewer', notify: false });
    assert.equal(full.status, 429); assert.equal(full.data.reason, 'pending_full');
  } finally {
    server?.kill();
    if (userIds.length) {
      await pool.query('DELETE FROM email_outbox WHERE recipient LIKE $1', ['zz-%@example.test']);
      await pool.query('DELETE FROM workspace_invitations WHERE workspace_owner_id=ANY($1::uuid[])', [userIds]);
      await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [userIds]);
    }
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
