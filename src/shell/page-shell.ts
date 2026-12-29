import logo from './logo.png?inline';
import { ICON_SPRITE } from './icons';
import { auth } from '../lib/auth';
import { workspaceBase } from '../lib/urls';
import { pointViews, renderBusinessNav } from './business-nav';
import { bindSidebarToggle } from './sidebar-toggle';
import { applyBackground } from './background';
import { bindThemeToggle } from './theme';
import { mountVerifyBanner } from './verify-banner';

const icon = (id: string) => `<svg class="i"><use href="#i-${id}"/></svg>`;

/** A workspace screen as a link. `data-view` lets business-nav move it to another workspace. */
const view = (name: string, id: string, label: string) =>
  `<a class="nv" data-view="${name}" href="/me/${name}">${icon(id)}${label}</a>`;

/** Sidebar and topbar for pages that are not the workspace screen. Same classes as the workspace shell, links instead of hash routes. */
const PAGE_SHELL = `<div class="app">
 <aside class="side" id="side">
  <button class="sidetog" id="sidetog" type="button" title="Thu nhỏ menu" aria-label="Thu nhỏ menu">${icon('right')}</button>
  <a class="brand" href="/me"><img src="${logo}" alt=""><span><b>MEMORY</b><small>LAB NOTEBOOK</small></span></a>
  <nav class="nav" aria-label="Main">
   <a class="nv" href="/me">${icon('home')}Tổng quan</a>
   ${view('workspace', 'user', 'Workspace')}
   ${view('projects', 'flask', 'Dự án')}
   <div class="nvsep" role="separator"></div>
   ${view('calc', 'calc', 'Tính toán')}
   ${view('analysis', 'atom', 'Kết quả phân tích')}
   ${view('chart', 'chart', 'Biểu đồ')}
   ${view('export', 'export', 'Xuất dữ liệu')}
   ${view('archive', 'archive', 'Lưu trữ')}
   ${view('trash', 'trash', 'Thùng rác')}
   <a class="nv" id="membersLink" href="/me/members">${icon('user')}Thành viên</a>
   <div id="orgNav"></div>
  </nav>
  <div class="sfoot">
   <button class="avbtn" id="avBtn" type="button" aria-label="Tài khoản">${icon('user')}</button>
   <a class="setbtn" href="/me/settings" style="text-decoration:none">${icon('gear')}Cài đặt</a>
   <button class="setbtn" id="pageLogout" type="button" aria-label="Đăng xuất" title="Đăng xuất" style="flex:none;width:34.2px">${icon('out')}</button>
  </div>
 </aside>
 <div class="sidescrim" id="sidescrim"></div>
 <div class="main">
  <header class="top">
   <button class="burger" id="burger" aria-label="Ẩn/hiện menu" aria-expanded="true">${icon('menu')}</button>
   <div class="crumb" id="crumb"></div>
   <span class="sp"></span>
   <button class="bell" id="themeBtn" type="button" aria-label="Chuyển sang giao diện tối" title="Chuyển sang giao diện tối" aria-pressed="false"><svg class="i"><use href="#i-moon"/></svg></button>
   <div class="uname"><svg viewBox="0 0 24 24"><use href="#i-user"/></svg><span id="topName"></span></div>
  </header>
  <main id="view" class="pg">Đang tải…</main>
 </div>
</div>`;

/** Mount the shell and return the content area. Page scripts keep finding it with `querySelector('main')`. */
export function mountPageShell(): HTMLElement {
  document.body.insertAdjacentHTML('afterbegin', ICON_SPRITE + PAGE_SHELL);
  document.body.classList.add('shelled');
  const crumb = document.getElementById('crumb')!;
  crumb.textContent = document.title.replace(/^MEMORY\s*·\s*/, '');
  // Another person's workspace (/w/<id>/members) keeps its own address; every other page points at /me.
  if (location.pathname.startsWith('/w/')) pointViews(workspaceBase());
  bindSidebarToggle();
  bindThemeToggle();
  applyBackground();
  document.getElementById('pageLogout')!.addEventListener('click', () => {
    void auth
      .logout()
      .catch(() => undefined)
      .finally(() => {
        location.href = '/login.html?out=1';
      });
  });
  void auth
    .restore()
    .then((user) => {
      if (user) document.getElementById('topName')!.textContent = user.name;
      mountVerifyBanner(user);
    })
    .catch(() => undefined);
  void renderBusinessNav(
    document.querySelector<HTMLAnchorElement>('#membersLink'),
    new URLSearchParams(location.search).get('workspace'),
  );
  return document.getElementById('view')!;
}
