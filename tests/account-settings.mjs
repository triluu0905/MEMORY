import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { testDatabaseUrl } from './helpers/test-database.mjs';

// Settings page, server cases A1 to A18 (specs/settings/ACCEPTANCE.md). Disposable database only.
const OLD = 'old-password-123456';
const NEW = 'new-password-654321';

test('account settings on the server', async (t) => {
  const databaseUrl = testDatabaseUrl();
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const uploadDir = await mkdtemp(join(tmpdir(), 'memory-settings-'));
  const port = 25000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const userIds = [];
  let server;
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    await pool.query("DELETE FROM users WHERE email LIKE 'zz-set-%@example.test'");
    // TRUST_PROXY lets each account come from its own address, so one case never spends another's limit.
    server = spawn(process.execPath, ['dist-server/server/server.js'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, DATABASE_URL: databaseUrl, UPLOAD_DIR: uploadDir, PORT: String(port), NODE_ENV: 'development', TRUST_PROXY: 'true' },
      stdio: 'ignore'
    });
    let ready = false;
    for (let attempt = 0; attempt < 40 && !ready; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${server.exitCode}`);
      try { ready = (await fetch(`${base}/api/health`)).ok; } catch { await new Promise(resolve => setTimeout(resolve, 100)); }
    }
    assert.ok(ready);

    const call = async (who, path, method = 'GET', payload, extra = {}) => {
      const headers = { 'x-forwarded-for': who?.ip ?? '10.9.9.9', ...(who?.cookie ? { cookie: who.cookie } : {}), ...extra };
      if (payload !== undefined) headers['content-type'] = 'application/json';
      const body = payload === undefined ? undefined : typeof payload === 'string' ? payload : JSON.stringify(payload);
      const response = await fetch(base + path, { method, headers, body });
      return { status: response.status, data: await response.json().catch(() => null), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    };
    let accounts = 0;
    const register = async (label, language) => {
      const ip = `10.0.0.${(accounts += 1)}`;
      const email = `zz-set-${label}-${suffix}@example.test`;
      const made = await call({ ip }, '/api/register', 'POST', { name: label, email, password: OLD });
      assert.equal(made.status, 200);
      userIds.push(made.data.user.id);
      if (language) await pool.query('UPDATE users SET language=$2 WHERE id=$1', [made.data.user.id, language]);
      return { id: made.data.user.id, email, ip, cookie: made.cookie };
    };
    const signIn = async (who, password) => call({ ip: who.ip }, '/api/login', 'POST', { email: who.email, password });
    const change = (who, payload, extra) => call(who, '/api/change-password', 'POST', payload, extra);
    const state = async (who) => ({
      password: (await pool.query('SELECT password_hash FROM users WHERE id=$1', [who.id])).rows[0].password_hash,
      sessions: (await pool.query('SELECT token_hash FROM sessions WHERE user_id=$1 ORDER BY token_hash', [who.id])).rows.map(r => r.token_hash)
    });
    const notices = async (who) => (await pool.query('SELECT recipient, subject, body FROM email_outbox WHERE dedupe_key LIKE $1', [`pwchanged:${who.id}:%`])).rows;

    await t.test('a new account keeps the language of the sign-up page, Vietnamese when none or unknown', async () => {
      for (const [sent, saved] of [['en', 'en'], ['vi', 'vi'], [undefined, 'vi'], ['fr', 'vi']]) {
        const ip = `10.0.1.${(accounts += 1)}`;
        const made = await call({ ip }, '/api/register', 'POST', { name: 'lang', email: `zz-set-lang-${sent}-${suffix}@example.test`, password: OLD, language: sent });
        assert.equal(made.status, 200);
        userIds.push(made.data.user.id);
        assert.equal(made.data.user.language, saved, `answer for ${sent}`);
        assert.equal((await call({ ip, cookie: made.cookie }, '/api/me')).data.user.language, saved, `stored for ${sent}`);
      }
    });

    await t.test('A1 to A4, A9: a correct change', async () => {
      const a = await register('a', 'en');
      const other = await register('other');
      const second = { ip: a.ip, cookie: (await signIn(a, OLD)).cookie };
      // A reset link issued before the change.
      assert.equal((await call({ ip: a.ip }, '/api/forgot-password', 'POST', { email: a.email })).status, 202);
      const resets = async () => (await pool.query('SELECT 1 FROM password_reset_tokens WHERE user_id=$1', [a.id])).rowCount;
      for (let attempt = 0; attempt < 30 && !(await resets()); attempt += 1) await new Promise(resolve => setTimeout(resolve, 100));
      assert.equal(await resets(), 1);
      const untouched = await state(other);

      const done = await change(a, { currentPassword: OLD, newPassword: NEW, id: other.id, userId: other.id, email: other.email });
      assert.equal(done.status, 200);

      assert.equal((await signIn(a, OLD)).status, 401, 'A1 old password is rejected');
      assert.equal((await signIn(a, NEW)).status, 200, 'A1 new password signs in');
      assert.equal((await call(a, '/api/me')).status, 200, 'A2 the session in use stays');
      assert.equal((await call(second, '/api/me')).status, 401, 'A2 the other session ends');
      assert.equal(await resets(), 0, 'A3 the earlier reset link is dead');
      const mail = await notices(a);
      assert.equal(mail.length, 1, 'A4 one notice');
      assert.equal(mail[0].recipient, a.email);
      assert.match(mail[0].subject, /password/i, 'A4 English for an English account');
      for (const secret of [OLD, NEW, 'token=']) assert.ok(!mail[0].body.includes(secret), `A4 the mail must not hold ${secret}`);
      assert.deepEqual(await state(other), untouched, 'A9 extra ids in the body are ignored');
      assert.equal((await notices(other)).length, 0);
    });

    await t.test('A4: the notice is Vietnamese by default', async () => {
      const v = await register('vi');
      assert.equal((await change(v, { currentPassword: OLD, newPassword: NEW })).status, 200);
      assert.match((await notices(v))[0].subject, /mật khẩu/i);
    });

    await t.test('A5: a wrong current password changes nothing', async () => {
      const b = await register('b');
      const before = await state(b);
      for (const currentPassword of ['not-the-password-1', 'x'.repeat(257)]) {
        const refused = await change(b, { currentPassword, newPassword: NEW });
        assert.equal(refused.status, 400);
        assert.equal(refused.data.code, 'wrong_password');
      }
      assert.deepEqual(await state(b), before);
      assert.equal((await notices(b)).length, 0);
      assert.equal((await call(b, '/api/me')).status, 200);
    });

    await t.test('A6: length limits and reuse of the old password', async () => {
      const c = await register('c');
      const before = await state(c);
      for (const newPassword of ['x'.repeat(11), 'x'.repeat(257), OLD]) {
        const refused = await change(c, { currentPassword: OLD, newPassword });
        assert.equal(refused.status, 400);
        assert.ok(refused.data.error);
        assert.notEqual(refused.data.code, 'wrong_password');
      }
      assert.deepEqual(await state(c), before);
      assert.equal((await change(c, { currentPassword: OLD, newPassword: 'y'.repeat(12) })).status, 200);
      assert.equal((await change(c, { currentPassword: 'y'.repeat(12), newPassword: 'z'.repeat(256) })).status, 200);
    });

    await t.test('A7: the ninth attempt in the window is refused', async () => {
      const d = await register('d');
      for (let attempt = 1; attempt <= 8; attempt += 1) assert.equal((await change(d, { currentPassword: 'guess-number-000', newPassword: NEW })).status, 400, `attempt ${attempt}`);
      assert.equal((await change(d, { currentPassword: OLD, newPassword: NEW })).status, 429);
      assert.equal((await signIn(d, OLD)).status, 200);
    });

    await t.test('A8: signed out or from another origin', async () => {
      const e = await register('e');
      const before = await state(e);
      assert.equal((await change({ ip: e.ip }, { currentPassword: OLD, newPassword: NEW })).status, 401);
      assert.equal((await change(e, { currentPassword: OLD, newPassword: NEW }, { origin: 'https://evil.example' })).status, 403);
      assert.equal((await change(e, { currentPassword: OLD, newPassword: NEW }, { 'sec-fetch-site': 'cross-site' })).status, 403);
      assert.deepEqual(await state(e), before);
    });

    await t.test('A10: bad or oversized requests', async () => {
      const f = await register('f');
      const before = await state(f);
      for (const payload of [{}, { currentPassword: OLD }, { newPassword: NEW }, { currentPassword: 1, newPassword: true }, { currentPassword: OLD, newPassword: ['a'.repeat(20)] }, 'not json', '[]']) {
        const { status } = await change(f, payload);
        assert.ok(status >= 400 && status < 500 && status !== 404, `${JSON.stringify(payload)} gave ${status}`);
      }
      // The server may close the socket before the whole body is sent; either way it must refuse and live on.
      // Its own connection: the unread rest of the body would otherwise stall the next request on a reused socket.
      const big = await change(f, `{"currentPassword":"${'x'.repeat(6 * 1024 * 1024)}"}`, { connection: 'close' }).catch(() => ({ status: 413 }));
      assert.equal(big.status, 413);
      assert.equal((await call(f, '/api/health')).status, 200);
      assert.deepEqual(await state(f), before);
    });

    await t.test('A11: if the notice cannot be queued, nothing changes', async () => {
      const g = await register('g');
      await signIn(g, OLD);
      const before = await state(g);
      const name = `zz_fail_${suffix}`;
      await pool.query(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced outbox failure'; END $$`);
      await pool.query(`CREATE TRIGGER ${name} BEFORE INSERT ON email_outbox FOR EACH ROW WHEN (NEW.dedupe_key LIKE 'pwchanged:${g.id}:%') EXECUTE FUNCTION ${name}()`);
      try {
        assert.equal((await change(g, { currentPassword: OLD, newPassword: NEW })).status, 500);
        assert.deepEqual(await state(g), before);
      } finally {
        await pool.query(`DROP TRIGGER ${name} ON email_outbox`);
        await pool.query(`DROP FUNCTION ${name}()`);
      }
    });

    await t.test('A12: two changes at once, only one wins', async () => {
      const h = await register('h');
      const second = { ip: h.ip, cookie: (await signIn(h, OLD)).cookie };
      const tries = ['first-new-password-1', 'second-new-password-2'];
      const results = await Promise.all([change(h, { currentPassword: OLD, newPassword: tries[0] }), change(second, { currentPassword: OLD, newPassword: tries[1] })]);
      const winners = results.filter(r => r.status === 200);
      assert.equal(winners.length, 1, results.map(r => r.status).join());
      // 409 when both passed the check; 400 or 401 when the loser arrived after the winner was done.
      assert.ok([400, 401, 409].includes(results.find(r => r.status !== 200).status));
      assert.equal((await signIn(h, tries[results.indexOf(winners[0])])).status, 200);
      assert.equal((await notices(h)).length, 1);
    });

    await t.test('A13: username, display name and duplicates', async () => {
      const i = await register('i');
      const j = await register('j');
      const save = (who, username, name) => call(who, '/api/me', 'PATCH', { name, lab: 'L1', language: 'vi', username });
      const set = await save(i, `zz${suffix}`, 'i');
      assert.equal(set.data.user.name, `zz${suffix}`);
      assert.equal(set.data.user.username, `zz${suffix}`);
      const cleared = await save(i, '', set.data.user.name);
      assert.equal(cleared.data.user.username, null);
      assert.equal(cleared.data.user.name, `zz${suffix}`);
      await save(i, `zz${suffix}`, 'i');
      assert.equal((await save(j, `zz${suffix}`, 'j')).status, 409);
    });

    await t.test('A15 to A18: the device list and signing out one device', async () => {
      const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
      const u = await register('dev');
      const stranger = await register('stranger');
      const login = await call({ ip: u.ip }, '/api/login', 'POST', { email: u.email, password: OLD }, { 'user-agent': CHROME });
      const second = { ip: u.ip, cookie: login.cookie };
      // A session from before the new columns, and one that ended.
      await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 day'),($3,$2,now()-interval '1 minute')", [`old-${suffix}`, u.id, `gone-${suffix}`]);

      const listed = await call(u, '/api/sessions');
      assert.equal(listed.status, 200);
      const list = listed.data.sessions;
      assert.equal(list.length, 3, 'A15 own live sessions only');
      assert.deepEqual(list.map(s => s.current), [true, false, false], 'A15 the device in use is first');
      const chrome = list.find(s => s.device === 'Chrome, Windows');
      assert.ok(chrome.createdAt && chrome.lastSeenAt);
      assert.deepEqual([list[2].device, list[2].createdAt, list[2].lastSeenAt], ['', null, null], 'A15 an older session has no name');
      for (const s of list) assert.deepEqual(Object.keys(s).sort(), ['createdAt', 'current', 'device', 'id', 'lastSeenAt'], 'A15 no token hash');
      assert.equal((await call({ ip: u.ip }, '/api/sessions')).status, 401);

      const end = (who, id, extra) => call(who, `/api/sessions/${id}`, 'DELETE', undefined, extra);
      assert.equal((await end(stranger, chrome.id)).status, 404, 'A17 not with another account');
      assert.equal((await end(u, chrome.id, { origin: 'https://evil.example' })).status, 403);
      assert.equal((await end(u, list[0].id)).status, 400, 'A17 not the device in use');
      assert.equal((await call(second, '/api/me')).status, 200);
      assert.equal((await end(u, chrome.id)).status, 200);
      assert.equal((await call(second, '/api/me')).status, 401, 'A16 that device is out');
      assert.equal((await call(u, '/api/me')).status, 200, 'A16 this one stays');
      assert.equal((await end(u, chrome.id)).status, 404, 'A17 already out');
      assert.equal((await call(u, '/api/sessions')).data.sessions.length, 2);

      const seen = async () => (await pool.query('SELECT last_seen_at FROM sessions WHERE id=$1', [list[0].id])).rows[0].last_seen_at.getTime();
      const first = await seen();
      await call(u, '/api/me');
      assert.equal(await seen(), first, 'A18 no write within 10 minutes');
      await pool.query("UPDATE sessions SET last_seen_at=now()-interval '11 minutes' WHERE id=$1", [list[0].id]);
      await call(u, '/api/me');
      assert.ok(await seen() >= first, 'A18 refreshed after 10 minutes');
    });

    await t.test('A14: a lab member exports only their own projects', async () => {
      const owner = await register('owner');
      const member = await register('member');
      const data = (id) => ({ projects: [{ id, name: `project ${id}`, samples: [] }], charts: [] });
      for (const [who, id] of [[owner, 'lab-only'], [member, 'mine']]) {
        const current = await call(who, '/api/workspace');
        assert.equal((await call(who, '/api/workspace', 'PUT', { data: data(id), revision: current.data.revision })).status, 200);
      }
      await pool.query("INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,'editor')", [owner.id, member.id]);
      const exported = await call(member, '/api/workspace');
      assert.equal(exported.data.workspaceId, member.id);
      assert.deepEqual(exported.data.data.projects.map(p => p.id), ['mine']);
    });
  } finally {
    if (server && server.exitCode === null) { server.kill(); await new Promise(resolve => server.once('exit', resolve)); }
    for (const id of userIds) {
      await pool.query('DELETE FROM email_outbox WHERE dedupe_key LIKE $1', [`%${id}%`]);
      await pool.query('DELETE FROM users WHERE id=$1', [id]);
    }
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
