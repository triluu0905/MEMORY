import { translateText } from '../i18n';
import { businessWorkspacePath } from '../urls';

type OrgLink = { name: string; slug: string };
type BusinessWorkspace = { id: string; org_slug: string; slug?: string | null };

/** Link the sidebar to the user's businesses and to business creation. Failure leaves the sidebar as it was. */
export async function renderBusinessNav(membersLink: HTMLAnchorElement | null, workspaceId: string | null): Promise<void> {
  const host = document.getElementById('orgNav');
  if (!host) return;
  try {
    const [orgs, spaces] = await Promise.all([
      fetch('/api/orgs', { credentials: 'same-origin' }).then(r => r.ok ? r.json() as Promise<{ organizations: OrgLink[] }> : { organizations: [] }),
      fetch('/api/workspaces', { credentials: 'same-origin' }).then(r => r.ok ? r.json() as Promise<{ businessWorkspaces: BusinessWorkspace[] }> : { businessWorkspaces: [] })
    ]);
    const current = spaces.businessWorkspaces.find(w => w.id === workspaceId);
    if (current && membersLink) { membersLink.removeAttribute('data-go'); membersLink.href = `/${encodeURIComponent(current.org_slug)}`; }
    if (current && location.search.includes('workspace=')) history.replaceState(null, '', businessWorkspacePath(current));
    const here = location.pathname.replace(/\/$/, '');
    const add = (href: string, text: string) => {
      const a = document.createElement('a');
      a.className = href === here ? 'nv on' : 'nv';
      a.href = href;
      a.title = text;
      const label = document.createElement('span');
      label.className = 'nm';
      label.textContent = text;
      a.append(label);
      host.append(a);
    };
    for (const org of orgs.organizations) add(`/${encodeURIComponent(org.slug)}`, org.name);
    add('/create-business.html', translateText('Tạo business'));
  } catch { /* the sidebar works without business links */ }
}
