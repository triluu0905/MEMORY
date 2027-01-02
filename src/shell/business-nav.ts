import { isPageSegment } from '../../server/slug.js';
import { translateText } from '../lib/i18n';
import { businessWorkspacePath, legacyViewSuffix, workspaceBase } from '../lib/urls';

type OrgLink = { name: string; slug: string };
type BusinessWorkspace = { id: string; org_slug: string; slug?: string | null };

/** Aim the page sidebar's views at one workspace. The workspace screen routes by itself. */
export function pointViews(base: string): void {
  const nav = document.querySelector<HTMLElement>('.nav');
  if (nav) nav.dataset.base = base;
}

/** Link the sidebar to the user's businesses and to business creation. Failure leaves the sidebar as it was. */
export async function renderBusinessNav(
  membersLink: HTMLAnchorElement | null,
  workspaceId: string | null,
): Promise<void> {
  const host = document.getElementById('orgNav');
  if (!host) return;
  try {
    const [orgs, spaces] = await Promise.all([
      fetch('/api/orgs', { credentials: 'same-origin' }).then((r) =>
        r.ok ? (r.json() as Promise<{ organizations: OrgLink[] }>) : { organizations: [] },
      ),
      fetch('/api/workspaces', { credentials: 'same-origin' }).then((r) =>
        r.ok
          ? (r.json() as Promise<{ businessWorkspaces: BusinessWorkspace[] }>)
          : { businessWorkspaces: [] },
      ),
    ]);
    const current = spaces.businessWorkspaces.find((w) => w.id === workspaceId);
    if (current && membersLink) {
      membersLink.removeAttribute('data-go');
      membersLink.href = `/${encodeURIComponent(current.org_slug)}`;
    }
    if (workspaceId && new URLSearchParams(location.search).has('workspace')) {
      const target = current
        ? businessWorkspacePath(current)
        : `/w/${encodeURIComponent(workspaceId)}`;
      if (!target.includes('?')) {
        history.replaceState(null, '', target + legacyViewSuffix());
        pointViews(target);
      }
    }
    const here = isPageSegment(location.pathname.split('/')[1] ?? '')
      ? location.pathname
      : workspaceBase();
    const make = (href: string, text: string) => {
      const a = document.createElement('a');
      a.className = href === here ? 'nv on' : 'nv';
      a.href = href;
      a.title = text;
      const label = document.createElement('span');
      label.className = 'nm';
      label.textContent = text;
      a.append(label);
      return a;
    };
    // "Thành viên" already opens the business page of the current workspace, so that business gets no second row.
    const others = orgs.organizations.filter((org) => org.slug !== current?.org_slug);
    const create = translateText('Tạo business');
    others.forEach((org, index) => {
      const link = make(`/${encodeURIComponent(org.slug)}`, org.name);
      if (index < others.length - 1) {
        host.append(link);
        return;
      }
      // Creating a business is rare: a "+" on the last row instead of a row of its own.
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center';
      link.style.flex = '1';
      const plus = document.createElement('a');
      plus.className = 'nv';
      plus.href = '/create-business';
      plus.title = create;
      plus.setAttribute('aria-label', create);
      plus.style.cssText = 'flex:none;width:44px;justify-content:center;text-decoration:none';
      plus.textContent = '+';
      row.append(link, plus);
      host.append(row);
    });
    if (!others.length) host.append(make('/create-business', create));
  } catch {
    /* the sidebar works without business links */
  }
}
