import { auth } from './auth';
import { fail } from './fail';
import { workspace } from './workspace';

declare global {
  interface Window { MemoryAuth: typeof auth; MemoryWorkspace: typeof workspace }
}

type OrgLink = { name: string; slug: string };
type BusinessWorkspace = { id: string; org_slug: string };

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
    add('create-business.html', 'Tạo business');
  } catch { /* the sidebar works without business links */ }
}

async function boot(): Promise<void> {
  try {
    const user = await auth.restore();
    if (!user) { location.replace('login.html'); return; }
    const params = new URLSearchParams(location.search);
    const invite = params.get('invite');
    let workspaceId = params.get('workspace');
    if (invite) {
      const response = await fetch('/api/invitations/accept', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: invite }) });
      const accepted = await response.json() as { workspaceId?: string; error?: string };
      if (!response.ok || !accepted.workspaceId) throw new Error(accepted.error || 'Không thể nhận lời mời');
      workspaceId = accepted.workspaceId;
      history.replaceState(null, '', `app.html?workspace=${encodeURIComponent(workspaceId)}`);
    }
    await workspace.load(workspaceId);
    window.MemoryAuth = auth;
    window.MemoryWorkspace = workspace;
    const membersLink = document.querySelector<HTMLAnchorElement>('#membersLink');
    if (membersLink && workspace.workspaceId) membersLink.href = `members.html?workspace=${encodeURIComponent(workspace.workspaceId)}`;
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
