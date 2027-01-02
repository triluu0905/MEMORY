import { iconSvg } from '../ui/icon';
import { loadPlace, placeHtml } from './place';
import { ICON_SPRITE } from './icons';
import { auth } from '../lib/auth';
import { SIDEBAR } from './sidebar-html';
import { bindPageSidebar, openWorkspace, readWorkspace, showUser } from './page-sidebar';
import { bindTopbar, OPEN_SAMPLE, topbarHtml } from './topbar';
import { installProjectAccess } from '../access/project-access-ui';
import { request } from '../lib/api';
import { locale } from '../lib/i18n';
import type { Project } from '../lib/workspace-types';
import { workspaceBase } from '../lib/urls';
import { pointViews, renderBusinessNav } from './business-nav';
import { bindSidebarToggle } from './sidebar-toggle';
import { applyBackground } from './background';
import { applyCardStyle } from './card-style';
import { applyTextSize } from './text-size';
import { bindThemeToggle } from './theme';
import { mountVerifyBanner } from './verify-banner';

/** Sidebar and topbar for pages that are not the workspace screen. Same classes as the workspace shell, links instead of hash routes. */
const PAGE_SHELL = `<div class="app">
${SIDEBAR} <div class="sidescrim" id="sidescrim"></div>
 <div class="main">
  ${topbarHtml()}
  <main id="view" class="pg">Đang tải…</main>
 </div>
</div>`;

/** Search and bell of the shared top bar, fed with the same workspace the sidebar lists. */
async function bindPageTopbar(): Promise<void> {
  const [user, loaded] = await Promise.all([auth.restore(), readWorkspace()]);
  if (!user || !loaded) return;
  const projects = () => (loaded.data?.projects ?? []) as unknown as Project[];
  const project = (id: string) => openWorkspace('/projects/' + encodeURIComponent(id));
  const bar = bindTopbar({
    projects,
    workspaceId: () => loaded.workspaceId,
    open: (id, sampleId) => {
      if (sampleId) sessionStorage.setItem(OPEN_SAMPLE, JSON.stringify({ p: id, sid: sampleId }));
      project(id);
    },
  });
  bar.renderBell();
  installProjectAccess({
    projects,
    workspaceId: () => loaded.workspaceId,
    wsRole: () => loaded.role,
    me: () => user.id,
    go: (_view, id) => {
      if (id) project(id);
    },
    toast: bar.say,
    // The bell opens no dialog; dialogs belong to the workspace screen.
    openDlg: () => undefined,
    closeDlg: () => undefined,
    rerender: bar.renderBell,
    locale,
    people: () => request('/workspace-people' + loaded.query),
  });
}

/** Mount the shell and return the content area. Page scripts keep finding it with `querySelector('main')`. */
export function mountPageShell(): HTMLElement {
  applyTextSize();
  document.body.insertAdjacentHTML('afterbegin', ICON_SPRITE + PAGE_SHELL);
  document.body.classList.add('shelled');
  const crumb = document.getElementById('crumb')!;
  const title = document.title.replace(/^MEMORY\s*·\s*/, '');
  // The members page belongs to one place; account and business pages do not.
  if (location.pathname.endsWith('/members')) {
    const name = document.createElement('b');
    name.textContent = title;
    crumb.innerHTML = placeHtml() + iconSvg('right');
    crumb.append(name);
    void loadPlace();
  } else crumb.textContent = title;
  // Another person's workspace (/w/<id>/members) keeps its own address; every other page points at /me.
  if (location.pathname.startsWith('/w/')) pointViews(workspaceBase());
  bindSidebarToggle();
  bindThemeToggle();
  applyBackground();
  applyCardStyle();
  void bindPageSidebar();
  void bindPageTopbar().catch(() => undefined);
  document.getElementById('avBtn')!.addEventListener('click', () => {
    document.getElementById('npop')!.classList.remove('on');
  });
  void auth
    .restore()
    .then((user) => {
      if (user) {
        document.getElementById('topName')!.textContent = user.name;
        showUser(user.name, user.lab);
      }
      mountVerifyBanner(user);
    })
    .catch(() => undefined);
  void renderBusinessNav(
    document.querySelector<HTMLAnchorElement>('#membersLink'),
    new URLSearchParams(location.search).get('workspace'),
  );
  return document.getElementById('view')!;
}
