import { auth } from './auth';
import { fail } from './fail';
import { workspace } from './workspace';
import { businessWorkspacePath, personalAppPath, personalMembersPath, workspaceIdFromLocation } from './urls';

declare global {
  interface Window { MemoryAuth: typeof auth; MemoryWorkspace: typeof workspace }
}

type OrgLink = { name: string; slug: string };
type BusinessWorkspace = { id: string; org_slug: string; slug?: string | null };

/** Link the sidebar to the user's businesses and to business creation. Failure leaves the sidebar as it was. */
async function renderBusinessNav(membersLink: HTMLAnchorElement | null, workspaceId: string | null): Promise<void> {
  const host = document.getElementById('orgNav');
  if (!host) return;
  try {
    const [orgs, spaces] = await Promise.all([
      fetch('/api/orgs', { credentials: 'same-origin' }).then(r => r.ok ? r.json() as Promise<{ organizations: OrgLink[] }> : { organizations: [] }),
      fetch('/api/workspaces', { credentials: 'same-origin' }).then(r => r.ok ? r.json() as Promise<{ businessWorkspaces: BusinessWorkspace[] }> : { businessWorkspaces: [] })
    ]);
    const current = spaces.businessWorkspaces.find(w => w.id === workspaceId);
    if (current && membersLink) membersLink.href = `/${encodeURIComponent(current.org_slug)}`;
    if (current && location.search.includes('workspace=')) history.replaceState(null, '', businessWorkspacePath(current));
    const add = (href: string, text: string) => {
      const a = document.createElement('a');
      a.className = 'nv';
      a.style.textDecoration = 'none';
      a.href = href;
      a.title = text;
      const label = document.createElement('span');
      label.className = 'nm';
      label.textContent = text;
      a.append(label);
      host.append(a);
    };
    for (const org of orgs.organizations) add(`/${encodeURIComponent(org.slug)}`, org.name);
    add('/create-business.html', 'Tạo business');
  } catch { /* the sidebar works without business links */ }
}

async function boot(): Promise<void> {
  try {
    const user = await auth.restore();
    if (!user) { location.replace(`/login.html?next=${encodeURIComponent(location.pathname + location.search)}`); return; }
    const params = new URLSearchParams(location.search);
    const invite = params.get('invite');
    const located = await workspaceIdFromLocation();
    if (located.redirected) return;
    let workspaceId = located.id;
    if (invite) {
      const response = await fetch('/api/invitations/accept', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: invite }) });
      const accepted = await response.json() as { workspaceId?: string; error?: string };
      if (!response.ok || !accepted.workspaceId) throw new Error(accepted.error || 'Không thể nhận lời mời');
      workspaceId = accepted.workspaceId;
      history.replaceState(null, '', personalAppPath(workspaceId, user.id));
    }
    await workspace.load(workspaceId);
    window.MemoryAuth = auth;
    window.MemoryWorkspace = workspace;
    const membersLink = document.querySelector<HTMLAnchorElement>('#membersLink');
    if (membersLink && workspace.workspaceId) membersLink.href = personalMembersPath(workspace.workspaceId, user.id);
    if (location.search.includes('workspace=') && workspace.workspaceId && !invite) history.replaceState(null, '', personalAppPath(workspace.workspaceId, user.id));
    void renderBusinessNav(membersLink, workspace.workspaceId);
    document.getElementById('saved')?.addEventListener('click', () => { void workspace.flush(); });
    window.addEventListener('online', () => { void workspace.flush(); });
    const loadUi = import.meta.glob('./workspace-ui.ts')['./workspace-ui.ts'];
    if (!loadUi) throw new Error('Workspace renderer missing');
    await loadUi();
  } catch (error) {
    fail(error);
  }
}
void boot();
