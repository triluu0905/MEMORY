import { iconSvg } from '../ui/icon';
import { ICON_SPRITE } from './icons';
import { auth } from '../lib/auth';
import { SIDEBAR } from './sidebar-html';
import { bindPageSidebar, showUser } from './page-sidebar';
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
  <header class="top">
   <button class="burger" id="burger" aria-label="Ẩn/hiện menu" aria-expanded="true">${iconSvg('menu')}</button>
   <div class="crumb" id="crumb"></div>
   <span class="sp"></span>
   <button class="bell" id="themeBtn" type="button" aria-label="Chuyển sang giao diện tối" title="Chuyển sang giao diện tối" aria-pressed="false">${iconSvg('moon')}</button>
   <div class="uname"><svg viewBox="0 0 24 24"><use href="#i-user"/></svg><span id="topName"></span></div>
  </header>
  <main id="view" class="pg">Đang tải…</main>
 </div>
</div>`;

/** Mount the shell and return the content area. Page scripts keep finding it with `querySelector('main')`. */
export function mountPageShell(): HTMLElement {
  applyTextSize();
  document.body.insertAdjacentHTML('afterbegin', ICON_SPRITE + PAGE_SHELL);
  document.body.classList.add('shelled');
  const crumb = document.getElementById('crumb')!;
  crumb.textContent = document.title.replace(/^MEMORY\s*·\s*/, '');
  // Another person's workspace (/w/<id>/members) keeps its own address; every other page points at /me.
  if (location.pathname.startsWith('/w/')) pointViews(workspaceBase());
  bindSidebarToggle();
  bindThemeToggle();
  applyBackground();
  applyCardStyle();
  void bindPageSidebar();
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
