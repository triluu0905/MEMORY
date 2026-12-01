// Readable addresses: /me, /me/members, /<business-slug>/<workspace-slug>. Legacy /app.html?workspace=<id> still works.
export type WorkspaceLink = { id: string; slug?: string | null; org_slug?: string | null };
type Listing = { businessWorkspaces: WorkspaceLink[] };
const enc = encodeURIComponent;

export const businessWorkspacePath = (w: WorkspaceLink): string => w.org_slug && w.slug ? `/${enc(w.org_slug)}/${enc(w.slug)}` : `/app.html?workspace=${enc(w.id)}`;
export const personalAppPath = (id: string, userId: string): string => id === userId ? '/me' : `/app.html?workspace=${enc(id)}`;
export const personalMembersPath = (id: string, userId: string): string => id === userId ? '/me/members' : `/members.html?workspace=${enc(id)}`;

/** Workspace id named by the address. `id` is null for /me (the signed-in user's own workspace). `redirected` is true when the page is leaving. */
export async function workspaceIdFromLocation(): Promise<{ id: string | null; redirected: boolean }> {
  const legacy = new URLSearchParams(location.search).get('workspace');
  if (legacy) return { id: legacy, redirected: false };
  const [first, second] = location.pathname.replace(/\/$/, '').split('/').slice(1).map(decodeURIComponent);
  if (!first || first === 'me' || !second || /\.html$/.test(first)) return { id: null, redirected: false };
  const listing = await fetch('/api/workspaces', { credentials: 'same-origin' }).then(r => r.ok ? r.json() as Promise<Listing> : { businessWorkspaces: [] });
  const hit = listing.businessWorkspaces.find(w => w.org_slug === first && w.slug === second);
  if (hit) return { id: hit.id, redirected: false };
  // The business may have a new address. The org endpoint answers with the current one.
  const moved = await fetch(`/api/orgs/${enc(first)}`, { credentials: 'same-origin' }).then(r => r.json().catch(() => ({}))) as { redirectTo?: string };
  if (moved.redirectTo) { location.replace(`/${enc(moved.redirectTo)}/${enc(second)}`); return { id: null, redirected: true }; }
  throw new Error('Không tìm thấy workspace');
}
