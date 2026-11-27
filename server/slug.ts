// Business slug rules (PRODUCT.md P1, P2). Pure functions: no I/O, not yet wired into server.ts.
export const SLUG_MIN_LENGTH = 3;
export const SLUG_MAX_LENGTH = 40;

// Every top-level static page and route must be listed here, or `/<slug>` could shadow it.
// tests/business-units.mjs checks that each root *.html file has an entry.
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'admin', 'api', 'app', 'assets', 'billing', 'business', 'create-business', 'dashboard', 'error',
  'forgot-password', 'health', 'help', 'index', 'login', 'logout', 'members', 'memory',
  'pay', 'payments', 'reset-password', 'settings', 'signup', 'static', 'support', 'www'
]);

export type SlugProblem = 'empty' | 'length' | 'format' | 'reserved';
export type SlugCheck = { ok: true; slug: string } | { ok: false; reason: SlugProblem };

const FORMAT = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

// ASCII-only lowercase. `String.prototype.toLowerCase` would turn U+212A (Kelvin sign) into "k".
export function normalizeSlug(input: string): string {
  return input.trim().replace(/[A-Z]/g, character => character.toLowerCase());
}

export function validateSlug(input: unknown): SlugCheck {
  if (typeof input !== 'string') return { ok: false, reason: 'empty' };
  const slug = normalizeSlug(input);
  if (!slug) return { ok: false, reason: 'empty' };
  if (slug.length < SLUG_MIN_LENGTH || slug.length > SLUG_MAX_LENGTH) return { ok: false, reason: 'length' };
  if (!FORMAT.test(slug)) return { ok: false, reason: 'format' };
  if (RESERVED_SLUGS.has(slug)) return { ok: false, reason: 'reserved' };
  return { ok: true, slug };
}
