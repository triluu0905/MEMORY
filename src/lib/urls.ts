// Readable addresses: /me, /me/members, /w/<id> (another person's personal workspace), /<business-slug>/<workspace-slug>.
// A view may follow the workspace address: /me/projects/<id>/work. Legacy /app.html?workspace=<id> and #/view links still work.
import { isPageSegment } from '../../server/slug.js';

export type WorkspaceLink = { id: string; slug?: string | null; org_slug?: string | null };
type Listing = { businessWorkspaces: WorkspaceLink[] };
const enc = encodeURIComponent;

export const businessWorkspacePath = (w: WorkspaceLink): string =>
  w.org_slug && w.slug ? `/${enc(w.org_slug)}/${enc(w.slug)}` : `/app?workspace=${enc(w.id)}`;
export const personalAppPath = (id: string, userId: string): string =>
  id === userId ? '/me' : `/w/${enc(id)}`;
export const personalMembersPath = (id: string, userId: string): string =>
  id === userId ? '/me/members' : `/members?workspace=${enc(id)}`;

/** Workspace id named by the address. `id` is null for /me (the signed-in user's own workspace). `redirected` is true when the page is leaving. */
export async function workspaceIdFromLocation(): Promise<{
  id: string | null;
  redirected: boolean;
}> {
  const legacy = new URLSearchParams(location.search).get('workspace');
  if (legacy) return { id: legacy, redirected: false };
  const [first, second] = location.pathname
    .replace(/\/$/, '')
    .split('/')
    .slice(1)
    .map(decodeURIComponent);
  if (first === 'w' && second) return { id: second, redirected: false };
  if (!first || first === 'me' || !second || isPageSegment(first))
    return { id: null, redirected: false };
  const listing = await fetch('/api/workspaces', { credentials: 'same-origin' }).then((r) =>
    r.ok ? (r.json() as Promise<Listing>) : { businessWorkspaces: [] },
  );
  const hit = listing.businessWorkspaces.find((w) => w.org_slug === first && w.slug === second);
  if (hit) return { id: hit.id, redirected: false };
  // The business may have a new address. The org endpoint answers with the current one.
  const moved = (await fetch(`/api/orgs/${enc(first)}`, { credentials: 'same-origin' }).then((r) =>
    r.json().catch(() => ({})),
  )) as { redirectTo?: string };
  if (moved.redirectTo) {
    location.replace(`/${enc(moved.redirectTo)}/${enc(second)}`);
    return { id: null, redirected: true };
  }
  throw new Error('Không tìm thấy team');
}

/** The workspace address in the current path, without the view: /me, /w/<id> or /<business>/<workspace>. */
export function workspaceBase(): string {
  const parts = location.pathname.split('/').filter(Boolean);
  if (!parts.length || isPageSegment(parts[0]!)) return '/me';
  return '/' + parts.slice(0, parts[0] === 'me' ? 1 : 2).join('/');
}

/** The view named by an old #/view/id/tab link, as a path suffix such as /projects/<id>/work. Empty for none or the menu. */
export function legacyViewSuffix(): string {
  const [view, id, tab] = location.hash.replace(/^#\/?/, '').split('/');
  if (!view || view === 'menu' || !/^[a-z]+$/.test(view)) return '';
  return (
    '/' +
    (view === 'project' ? 'projects' : view) +
    (id ? '/' + id : '') +
    (id && tab ? '/' + tab : '')
  );
}
