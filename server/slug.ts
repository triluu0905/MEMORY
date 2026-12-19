// Business slug rules (PRODUCT.md P1, P2). Pure functions: no I/O, not yet wired into server.ts.
export const SLUG_MIN_LENGTH = 3;
export const SLUG_MAX_LENGTH = 40;

// Every top-level static page and route must be listed here, or `/<slug>` could shadow it.
// tests/business-units.mjs checks that each root *.html file has an entry.
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'admin', 'api', 'app', 'assets', 'billing', 'business', 'cookie-policy', 'create-business', 'dashboard', 'error',
  'forgot-password', 'health', 'help', 'index', 'login', 'logout', 'me', 'members', 'memory',
  'pay', 'payments', 'privacy', 'reset-password', 'settings', 'signup', 'static', 'support', 'verify-email', 'www'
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

/** Which built page serves a URL path, or null when the path is a plain file or unknown. Pure, shared by server and dev server.
 *  /<biz> business page, /<biz>/<workspace> app, /me app (own workspace), /me/members members page. */
export function pageForPath(pathname: string): string | null {
  const parts = pathname.replace(/\/$/, '').split('/').slice(1);
  if (!parts.length || parts.length > 2 || parts.some(part => !part || part.includes('.'))) return null;
  const [first, second] = parts;
  if (first === 'me') return !second ? '/app.html' : second === 'members' ? '/members.html' : null;
  if (!validateSlug(first).ok) return null;
  if (!second) return '/business.html';
  return WORKSPACE_FORMAT.test(second) ? '/app.html' : null;
}
const WORKSPACE_FORMAT = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
