import type pg from 'pg';
import { withTransaction, isUnique } from '../db.js';
import type { Account } from '../http.js';

export type UserRow = Account & { password_salt: string; password_hash: string };

/** Accounts, sessions and password-reset tokens. */
export interface UserRepository {
  findByEmail(email: string): Promise<UserRow | null>;
  create(user: { id: string; email: string; name: string; salt: string; hash: string }): Promise<'created' | 'duplicate'>;
  updateProfile(id: string, name: string, lab: string, language: 'vi' | 'en'): Promise<Account>;
  bySession(tokenHash: string): Promise<Account | null>;
  createSession(tokenHash: string, userId: string, ageSeconds: number): Promise<void>;
  deleteSession(tokenHash: string): Promise<void>;
  replaceResetToken(userId: string, tokenHash: string, ttlSeconds: number): Promise<void>;
  /** Consumes the token and sets the password. False when the token is invalid or expired. */
  resetPassword(tokenHash: string, salt: string, hash: string): Promise<boolean>;
}

export class PgUserRepository implements UserRepository {
  constructor(private readonly pool: pg.Pool) {}
  async findByEmail(email: string): Promise<UserRow | null> {
    return (await this.pool.query<UserRow>('SELECT * FROM users WHERE email=$1', [email])).rows[0] ?? null;
  }
  async create(user: { id: string; email: string; name: string; salt: string; hash: string }): Promise<'created' | 'duplicate'> {
    try {
      await this.pool.query('INSERT INTO users(id,email,name,password_salt,password_hash) VALUES($1,$2,$3,$4,$5)', [user.id, user.email, user.name, user.salt, user.hash]);
      return 'created';
    } catch (error) { if (isUnique(error)) return 'duplicate'; throw error; }
  }
  async updateProfile(id: string, name: string, lab: string, language: 'vi' | 'en'): Promise<Account> {
    const { rows } = await this.pool.query<Account>('UPDATE users SET name=$1,lab=$2,language=$3 WHERE id=$4 RETURNING id,email,name,lab,language', [name, lab, language, id]);
    return rows[0]!;
  }
  async bySession(tokenHash: string): Promise<Account | null> {
    const { rows } = await this.pool.query<Account>('SELECT u.id, u.email, u.name, u.lab, u.language FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()', [tokenHash]);
    return rows[0] ?? null;
  }
  async createSession(tokenHash: string, userId: string, ageSeconds: number): Promise<void> {
    await this.pool.query('DELETE FROM sessions WHERE expires_at < now()');
    await this.pool.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+($3 * interval '1 second'))", [tokenHash, userId, ageSeconds]);
  }
  async deleteSession(tokenHash: string): Promise<void> { await this.pool.query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash]); }
  async replaceResetToken(userId: string, tokenHash: string, ttlSeconds: number): Promise<void> {
    await this.pool.query('DELETE FROM password_reset_tokens WHERE user_id=$1 OR expires_at<=now()', [userId]);
    await this.pool.query("INSERT INTO password_reset_tokens(token_hash,user_id,expires_at) VALUES($1,$2,now()+($3 * interval '1 second'))", [tokenHash, userId, ttlSeconds]);
  }
  async resetPassword(tokenHash: string, salt: string, hash: string): Promise<boolean> {
    return withTransaction(this.pool, async client => {
      const { rows } = await client.query<{ user_id: string }>('SELECT user_id FROM password_reset_tokens WHERE token_hash=$1 AND expires_at>now() FOR UPDATE', [tokenHash]);
      if (!rows[0]) return false;
      await client.query('UPDATE users SET password_salt=$1,password_hash=$2 WHERE id=$3', [salt, hash, rows[0].user_id]);
      await client.query('DELETE FROM sessions WHERE user_id=$1', [rows[0].user_id]);
      await client.query('DELETE FROM password_reset_tokens WHERE user_id=$1', [rows[0].user_id]);
      return true;
    });
  }
}
