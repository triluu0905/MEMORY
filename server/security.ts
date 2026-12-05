import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

export const hash = (value: string): string => createHash('sha256').update(value).digest('hex');
export const validPassword = (value: string): boolean => value.length >= 12 && value.length <= 256;

/** `scrypt-v1` is the original default cost, kept only to verify old accounts. New hashes use the current algorithm. */
export type PasswordAlgo = 'scrypt-v1' | 'scrypt-v2';
export const CURRENT_ALGO: PasswordAlgo = 'scrypt-v2';
const KEY_BYTES = 64;
const PARAMS: Record<PasswordAlgo, ScryptOptions> = {
  'scrypt-v1': { N: 16384, r: 8, p: 1 },
  'scrypt-v2': { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }
};
const isAlgo = (value: unknown): value is PasswordAlgo => typeof value === 'string' && Object.hasOwn(PARAMS, value);

/** Each v2 hash needs about 128 MB, so only a few run at once; the rest wait. */
const MAX_CONCURRENT = 2;
let active = 0;
const waiting: Array<() => void> = [];
async function acquire(): Promise<void> {
  if (active < MAX_CONCURRENT) { active += 1; return; }
  await new Promise<void>(resolve => waiting.push(resolve));
}
function release(): void {
  const next = waiting.shift();
  if (next) next(); else active -= 1;
}

async function derive(plain: string, salt: string, algo: PasswordAlgo): Promise<Buffer> {
  await acquire();
  try {
    return await new Promise<Buffer>((resolve, reject) => scrypt(plain, salt, KEY_BYTES, PARAMS[algo], (error, key) => error ? reject(error) : resolve(key)));
  } finally { release(); }
}

export type StoredPassword = { salt: string; hash: string; algo: PasswordAlgo };

/** Hash a new password with a fresh salt and the current algorithm. */
export async function hashPassword(plain: string): Promise<StoredPassword> {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: (await derive(plain, salt, CURRENT_ALGO)).toString('hex'), algo: CURRENT_ALGO };
}

const DUMMY_SALT = '00000000000000000000000000000000';

/**
 * Check a password. With no stored password (unknown account) it still runs one current-cost hash, so the work matches a wrong password.
 * `rehash` is true when the password is right but was stored with an older algorithm.
 */
export async function verifyPassword(plain: string, stored: { password_salt: string; password_hash: string; password_algo?: string } | null): Promise<{ ok: boolean; rehash: boolean }> {
  const algo = stored ? stored.password_algo : CURRENT_ALGO;
  if (!isAlgo(algo)) { await derive(plain, DUMMY_SALT, CURRENT_ALGO); return { ok: false, rehash: false }; }
  const key = await derive(plain, stored?.password_salt ?? DUMMY_SALT, algo);
  const expected = stored ? Buffer.from(stored.password_hash, 'hex') : Buffer.alloc(KEY_BYTES);
  const ok = !!stored && expected.length === key.length && timingSafeEqual(key, expected);
  return { ok, rehash: ok && algo !== CURRENT_ALGO };
}
