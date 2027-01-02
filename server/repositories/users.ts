import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { withTransaction, isUnique } from '../db.js';
import type { Account } from '../http.js';
import { RESET_LIMITS } from '../invitation-limits.js';
import { enqueueMail, PASSWORD_CHANGED_KEY_PREFIX, RESET_KEY_PREFIX, VERIFY_KEY_PREFIX } from '../outbox.js';

const VERIFIED = '(email_verified_at IS NOT NULL)';
function withVerified(row: UserRow | undefined): UserRow | null { return row ? { ...row, emailVerified: !!row.emailVerified } : null; }

export type UserRow = Account & { password_salt: string; password_hash: string; password_algo: string };

type NewUser = { id: string; email: string; username: string | null; name: string; language: 'vi' | 'en'; salt: string; hash: string; algo: string };
export type VerificationIssue = 'created' | 'too_soon' | 'already_verified';

/** One signed-in device. `createdAt` and `lastSeenAt` are null for a session from before they were recorded. */
export type SessionRow = { id: string; device: string; createdAt: string | null; lastSeenAt: string | null; current: boolean };

/** Accounts, sessions and password-reset tokens. */
export interface UserRepository {
  findByEmail(email: string): Promise<UserRow | null>;
  findByUsername(username: string): Promise<UserRow | null>;
  create(user: NewUser): Promise<'created' | 'duplicate' | 'duplicate_username'>;
  updateProfile(id: string, name: string, lab: string, language: 'vi' | 'en', username?: string | null): Promise<Account | 'duplicate_username'>;
  bySession(tokenHash: string): Promise<Account | null>;
  createSession(tokenHash: string, userId: string, ageSeconds: number, device: string): Promise<void>;
  /** The account's live sessions: the one in use first, then the most recently used. */
  listSessions(userId: string, currentHash: string): Promise<SessionRow[]>;
  /** Ends one session of this account. False when it is not there or belongs to someone else. */
  deleteSessionById(userId: string, id: string): Promise<boolean>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteAllSessions(userId: string): Promise<void>;
  /** Replaces the user's reset token and queues the mail in one transaction. `link` is the full reset URL. `limited` when the account already got its share of reset mail this hour: nothing changes. */
  replaceResetToken(userId: string, tokenHash: string, ttlSeconds: number, link: string): Promise<'queued' | 'limited'>;
  /** Consumes the token and sets the password. False when the token is invalid or expired. */
  resetPassword(tokenHash: string, salt: string, hash: string, algo: string): Promise<boolean>;
  /** Replace an older hash after a correct login. Does nothing when the stored hash changed meanwhile (for example a reset). */
  upgradePassword(id: string, oldHash: string, salt: string, hash: string, algo: string): Promise<void>;
  /** The stored password of a signed-in account. */
  passwordOf(id: string): Promise<{ password_salt: string; password_hash: string; password_algo: string } | null>;
  /**
   * Sets a new password, ends every other session, drops reset links and queues the notice mail, all or nothing.
   * False when the stored hash is no longer `oldHash`. `link` is the forgot-password page.
   */
  changePassword(id: string, oldHash: string, next: { salt: string; hash: string; algo: string }, keepSessionHash: string, link: string): Promise<boolean>;
  /** Store a verification token for the account's current email. `too_soon` when one was issued less than `minIntervalSeconds` ago. */
  /** Stores the token and queues the mail in one transaction. `link` is the full verification URL. */
  issueVerification(userId: string, tokenHash: string, ttlSeconds: number, minIntervalSeconds: number, link: string): Promise<VerificationIssue>;
  /** Consume the token and mark the email verified. False when the token is invalid, expired or the email changed. */
  verifyEmail(tokenHash: string): Promise<boolean>;
}

export class PgUserRepository implements UserRepository {
  constructor(private readonly pool: pg.Pool) {}
  async findByEmail(email: string): Promise<UserRow | null> {
    return withVerified((await this.pool.query<UserRow>(`SELECT *, ${VERIFIED} AS "emailVerified" FROM users WHERE email=$1`, [email])).rows[0]);
  }
  async findByUsername(username: string): Promise<UserRow | null> {
    return withVerified((await this.pool.query<UserRow>(`SELECT *, ${VERIFIED} AS "emailVerified" FROM users WHERE lower(username)=$1`, [username])).rows[0]);
  }
  async create(user: NewUser): Promise<'created' | 'duplicate' | 'duplicate_username'> {
    try {
      await this.pool.query('INSERT INTO users(id,email,username,name,language,password_salt,password_hash,password_algo) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [user.id, user.email, user.username, user.name, user.language, user.salt, user.hash, user.algo]);
      return 'created';
    } catch (error) {
      if (isUnique(error)) return (error as { constraint?: string }).constraint === 'users_username_lower_idx' ? 'duplicate_username' : 'duplicate';
      throw error;
    }
  }
  /** `username` undefined leaves it unchanged; null clears it. */
  async updateProfile(id: string, name: string, lab: string, language: 'vi' | 'en', username?: string | null): Promise<Account | 'duplicate_username'> {
    try {
      const { rows } = await this.pool.query<Account>('UPDATE users SET name=$1,lab=$2,language=$3,username=CASE WHEN $5::boolean THEN $6 ELSE username END WHERE id=$4 RETURNING id,email,username,name,lab,language,'+VERIFIED+' AS "emailVerified"', [name, lab, language, id, username !== undefined, username ?? null]);
      return rows[0]!;
    } catch (error) { if (isUnique(error)) return 'duplicate_username'; throw error; }
  }
  async bySession(tokenHash: string): Promise<Account | null> {
    const { rows } = await this.pool.query<Account & { stale: boolean }>('SELECT u.id, u.email, u.username, u.name, u.lab, u.language, (u.email_verified_at IS NOT NULL) AS "emailVerified", (s.last_seen_at IS NULL OR s.last_seen_at<now()-interval \'10 minutes\') AS stale FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()', [tokenHash]);
    if (!rows[0]) return null;
    const { stale, ...account } = rows[0];
    // At most one write per 10 minutes and session, so a busy page does not write on every request.
    if (stale) await this.pool.query('UPDATE sessions SET last_seen_at=now() WHERE token_hash=$1', [tokenHash]);
    return account;
  }
  async createSession(tokenHash: string, userId: string, ageSeconds: number, device: string): Promise<void> {
    await this.pool.query('DELETE FROM sessions WHERE expires_at < now()');
    await this.pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,device,created_at,last_seen_at) VALUES($1,$2,now()+($3 * interval '1 second'),$4,now(),now())", [tokenHash, userId, ageSeconds, device]);
  }
  async listSessions(userId: string, currentHash: string): Promise<SessionRow[]> {
    const { rows } = await this.pool.query<SessionRow>('SELECT id, device, created_at AS "createdAt", last_seen_at AS "lastSeenAt", (token_hash=$2) AS current FROM sessions WHERE user_id=$1 AND expires_at>now() ORDER BY current DESC, last_seen_at DESC NULLS LAST, id', [userId, currentHash]);
    return rows;
  }
  async deleteSessionById(userId: string, id: string): Promise<boolean> {
    return (await this.pool.query('DELETE FROM sessions WHERE user_id=$1 AND id=$2', [userId, id])).rowCount === 1;
  }
  async deleteAllSessions(userId: string): Promise<void> { await this.pool.query('DELETE FROM sessions WHERE user_id=$1', [userId]); }
  async deleteSession(tokenHash: string): Promise<void> { await this.pool.query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash]); }
  async replaceResetToken(userId: string, tokenHash: string, ttlSeconds: number, link: string): Promise<'queued' | 'limited'> {
    return withTransaction(this.pool, async (client): Promise<'queued' | 'limited'> => {
      const user = (await client.query<{ email: string; language: string | null }>('SELECT email, language FROM users WHERE id=$1 FOR UPDATE', [userId])).rows[0];
      if (!user) return 'limited';
      const recent = await client.query("SELECT count(*)::integer AS n FROM email_outbox WHERE dedupe_key LIKE $1 AND created_at>now()-interval '1 hour'", [`${RESET_KEY_PREFIX}${userId}:%`]);
      if (recent.rows[0].n >= RESET_LIMITS.perHour) return 'limited';
      await client.query('DELETE FROM password_reset_tokens WHERE user_id=$1 OR expires_at<=now()', [userId]);
      await client.query("INSERT INTO password_reset_tokens(token_hash,user_id,expires_at) VALUES($1,$2,now()+($3 * interval '1 second'))", [tokenHash, userId, ttlSeconds]);
      // An older link is dead now, so drop its mail if it has not gone out yet.
      await client.query("DELETE FROM email_outbox WHERE status='pending' AND dedupe_key LIKE $1", [`${RESET_KEY_PREFIX}${userId}:%`]);
      await enqueueMail(client, `${RESET_KEY_PREFIX}${userId}:${tokenHash}`, { email: user.email, language: user.language }, 'password_reset', { link });
      return 'queued';
    });
  }
  async resetPassword(tokenHash: string, salt: string, hash: string, algo: string): Promise<boolean> {
    return withTransaction(this.pool, async client => {
      const { rows } = await client.query<{ user_id: string }>('SELECT user_id FROM password_reset_tokens WHERE token_hash=$1 AND expires_at>now() FOR UPDATE', [tokenHash]);
      if (!rows[0]) return false;
      // The reset link reached the mailbox, so the email is proven too.
      await client.query('UPDATE users SET password_salt=$1,password_hash=$2,password_algo=$4,email_verified_at=coalesce(email_verified_at,now()) WHERE id=$3', [salt, hash, rows[0].user_id, algo]);
      await client.query('DELETE FROM sessions WHERE user_id=$1', [rows[0].user_id]);
      await client.query('DELETE FROM password_reset_tokens WHERE user_id=$1', [rows[0].user_id]);
      return true;
    });
  }
  async upgradePassword(id: string, oldHash: string, salt: string, hash: string, algo: string): Promise<void> {
    await this.pool.query('UPDATE users SET password_salt=$3,password_hash=$4,password_algo=$5 WHERE id=$1 AND password_hash=$2', [id, oldHash, salt, hash, algo]);
  }
  async passwordOf(id: string): Promise<{ password_salt: string; password_hash: string; password_algo: string } | null> {
    const { rows } = await this.pool.query<{ password_salt: string; password_hash: string; password_algo: string }>('SELECT password_salt,password_hash,password_algo FROM users WHERE id=$1', [id]);
    return rows[0] ?? null;
  }
  async changePassword(id: string, oldHash: string, next: { salt: string; hash: string; algo: string }, keepSessionHash: string, link: string): Promise<boolean> {
    return withTransaction(this.pool, async client => {
      const { rows } = await client.query<{ email: string; language: string | null }>('UPDATE users SET password_salt=$3,password_hash=$4,password_algo=$5 WHERE id=$1 AND password_hash=$2 RETURNING email,language', [id, oldHash, next.salt, next.hash, next.algo]);
      if (!rows[0]) return false;
      await client.query('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2', [id, keepSessionHash]);
      await client.query('DELETE FROM password_reset_tokens WHERE user_id=$1', [id]);
      await client.query("DELETE FROM email_outbox WHERE status='pending' AND dedupe_key LIKE $1", [`${RESET_KEY_PREFIX}${id}:%`]);
      await enqueueMail(client, `${PASSWORD_CHANGED_KEY_PREFIX}${id}:${randomUUID()}`, rows[0], 'password_changed', { link });
      return true;
    });
  }
  async issueVerification(userId: string, tokenHash: string, ttlSeconds: number, minIntervalSeconds: number, link: string): Promise<VerificationIssue> {
    return withTransaction(this.pool, async client => {
      const user = (await client.query<{ email: string; language: string | null; verified: boolean }>('SELECT email, language, (email_verified_at IS NOT NULL) AS verified FROM users WHERE id=$1 FOR UPDATE', [userId])).rows[0];
      if (!user || user.verified) return 'already_verified';
      await client.query('DELETE FROM email_verification_tokens WHERE expires_at<=now()');
      const recent = await client.query("SELECT 1 FROM email_verification_tokens WHERE user_id=$1 AND created_at>now()-($2 * interval '1 second')", [userId, minIntervalSeconds]);
      if (recent.rowCount) return 'too_soon';
      await client.query('DELETE FROM email_verification_tokens WHERE user_id=$1', [userId]);
      await client.query("INSERT INTO email_verification_tokens(token_hash,user_id,email,expires_at) VALUES($1,$2,$3,now()+($4 * interval '1 second'))", [tokenHash, userId, user.email, ttlSeconds]);
      // An older link is dead now, so drop its mail if it has not gone out yet.
      await client.query("DELETE FROM email_outbox WHERE status='pending' AND dedupe_key LIKE $1", [`${VERIFY_KEY_PREFIX}${userId}:%`]);
      await enqueueMail(client, `${VERIFY_KEY_PREFIX}${userId}:${tokenHash}`, { email: user.email, language: user.language }, 'email_verification', { link });
      return 'created';
    });
  }
  async verifyEmail(tokenHash: string): Promise<boolean> {
    return withTransaction(this.pool, async client => {
      const { rows } = await client.query<{ user_id: string; email: string }>('SELECT user_id, email FROM email_verification_tokens WHERE token_hash=$1 AND expires_at>now() FOR UPDATE', [tokenHash]);
      if (!rows[0]) return false;
      const done = await client.query('UPDATE users SET email_verified_at=coalesce(email_verified_at,now()) WHERE id=$1 AND email=$2', [rows[0].user_id, rows[0].email]);
      await client.query('DELETE FROM email_verification_tokens WHERE user_id=$1', [rows[0].user_id]);
      return (done.rowCount ?? 0) > 0;
    });
  }
}
