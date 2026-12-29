/** Small helpers for checking data from outside. Pure functions, no database. */

/** Outcome of reading one input: the clean value, or a message for the person and a code for the client. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string; code: string };

export const bad = (code: string, error: string): { ok: false; error: string; code: string } => ({ ok: false, error, code });

/** True for a JSON object: not null, not a list. */
export const plain = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
