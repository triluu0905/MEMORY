import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pg from 'pg';
import { deleteOldSentMail } from '../dist-server/server/outbox.js';
import { PgUserRepository } from '../dist-server/server/repositories/users.js';

// Reset mail limit per account and outbox retention. Disposable database only.
test('reset mail limit and sent mail retention', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || databaseUrl === process.env.DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const ids = [];
  try {
    await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    const users = new PgUserRepository(pool);
    const make = async label => {
      const id = randomUUID();
      ids.push(id);
      await pool.query("INSERT INTO users(id,email,name,password_salt,password_hash,password_algo) VALUES($1,$2,'T','s','h','scrypt-v2')", [id, `zz-${label}-${id}@example.test`]);
      return id;
    };
    const a = await make('a');
    const b = await make('b');
    const reset = (id, n) => users.replaceResetToken(id, `hash-${id}-${n}`, 3600, `https://example.test/r?t=${n}`);
    const count = async id => (await pool.query("SELECT count(*)::integer AS n FROM email_outbox WHERE dedupe_key LIKE $1", [`reset:${id}:%`])).rows[0].n;
    const markSent = id => pool.query("UPDATE email_outbox SET status='sent', body='' WHERE dedupe_key LIKE $1", [`reset:${id}:%`]);

    // Three mail per hour, the fourth is refused and changes nothing
    for (let n = 1; n <= 3; n += 1) { assert.equal(await reset(a, n), 'queued'); await markSent(a); }
    const tokenBefore = (await pool.query('SELECT token_hash FROM password_reset_tokens WHERE user_id=$1', [a])).rows[0].token_hash;
    assert.equal(await reset(a, 4), 'limited');
    assert.equal(await count(a), 3);
    assert.equal((await pool.query('SELECT token_hash FROM password_reset_tokens WHERE user_id=$1', [a])).rows[0].token_hash, tokenBefore, 'the working link is not replaced by a refused request');
    assert.equal(await reset(b, 1), 'queued', 'another account is not affected');

    // Older than an hour leaves the window
    await pool.query("UPDATE email_outbox SET created_at = now() - interval '2 hours' WHERE dedupe_key LIKE $1", [`reset:${a}:%`]);
    assert.equal(await reset(a, 5), 'queued');

    // Retention removes sent mail past the period, keeps recent, pending and failed mail
    const row = (key, status, sentAgo) => pool.query("INSERT INTO email_outbox(id,dedupe_key,recipient,subject,body,status,sent_at) VALUES($1,$2,'zz-keep@example.test','S','B',$3, CASE WHEN $4::text IS NULL THEN NULL ELSE now() - $4::interval END)", [randomUUID(), `retention:${key}:${a}`, status, sentAgo]);
    await row('old-sent', 'sent', '40 days');
    await row('new-sent', 'sent', '2 days');
    await row('old-failed', 'failed', null);
    await row('pending', 'pending', null);
    await deleteOldSentMail(pool, 30);
    const left = (await pool.query("SELECT dedupe_key FROM email_outbox WHERE dedupe_key LIKE $1", [`retention:%:${a}`])).rows.map(r => r.dedupe_key.split(':')[1]).sort();
    assert.deepEqual(left, ['new-sent', 'old-failed', 'pending']);
  } finally {
    await pool.query("DELETE FROM email_outbox WHERE recipient LIKE 'zz-%@example.test'").catch(() => undefined);
    if (ids.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
    await pool.end();
  }
});
