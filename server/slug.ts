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

/** Views of the workspace app that may follow a workspace address. The app maps `project` to the plural `projects`. */
export const APP_VIEWS: ReadonlySet<string> = new Set(['projects', 'calc', 'chart', 'export', 'archive', 'members', 'workspace', 'analysis', 'trash']);
const VIEW_PART = /^[A-Za-z0-9_-]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** True when `rest` is a known app view with at most an id and a tab after it. */
const isAppView = (rest: string[]): boolean => rest.length <= 3 && APP_VIEWS.has(rest[0]!) && rest.slice(1).every(part => VIEW_PART.test(part));

/** Static pages with an address of their own: /login serves login.html. Every name is also a reserved slug. */
export const PAGE_NAMES: ReadonlySet<string> = new Set([
  'admin', 'app', 'cookie-policy', 'create-business', 'error', 'forgot-password', 'login', 'members', 'privacy',
  'reset-password', 'settings', 'signup', 'verify-email'
]);

/** True for the first segment of a static page address, in the clean form or the old `.html` one. */
export const isPageSegment = (segment: string): boolean => PAGE_NAMES.has(segment) || segment.endsWith('.html');

/** Clean address for an old `.html` one, so saved links and links in sent mail keep working. Null when there is none. */
export function canonicalPath(pathname: string): string | null {
  if (pathname === '/index.html') return '/';
  const name = /^\/([a-z-]+)\.html$/.exec(pathname)?.[1];
  return name && PAGE_NAMES.has(name) ? `/${name}` : null;
}

/** Which built page serves a URL path, or null when the path is a plain file or unknown. Pure, shared by server and dev server.
 *  Workspace bases: /me (own workspace), /w/<uuid> (another person's personal workspace), /<biz>/<workspace>.
 *  A base may be followed by an app view, such as /me/projects/<id>/work. /me/members stays the members page. /<biz> is the business page. */
export function pageForPath(pathname: string): string | null {
  const parts = pathname.replace(/\/$/, '').split('/').slice(1);
  if (!parts.length || parts.length > 5 || parts.some(part => !part || part.includes('.'))) return null;
  const [first, second] = parts;
  if (parts.length === 1 && PAGE_NAMES.has(first!)) return `/${first}.html`;
  if (first === 'me') {
    if (!second) return '/app.html';
    if (second === 'members' && parts.length === 2) return '/members.html';
    if (second === 'settings' && parts.length === 2) return '/settings.html';
    return isAppView(parts.slice(1)) ? '/app.html' : null;
  }
  if (first === 'w') return second && UUID.test(second) && (parts.length === 2 || isAppView(parts.slice(2))) ? '/app.html' : null;
  if (!validateSlug(first).ok) return null;
  if (!second) return '/business.html';
  if (!WORKSPACE_FORMAT.test(second)) return null;
  return parts.length === 2 || isAppView(parts.slice(2)) ? '/app.html' : null;
}
const WORKSPACE_FORMAT = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
