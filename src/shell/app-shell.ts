import logo from './logo.png?inline';
import { ICON_SPRITE } from './icons';
import { applyBackground } from './background';
import { bindThemeToggle } from './theme';

const LOGO = logo;

/** Sidebar and topbar of the workspace screen. Ids and classes are bound by workspace/entry.ts, so keep them as they are. */
const APP_SHELL = `<div class="app">
 <aside class="side" id="side">
  <button class="sidetog" id="sidetog" type="button" title="Thu nhỏ menu" aria-label="Thu nhỏ menu"><svg class="i"><use href="#i-right"/></svg></button>
  <a class="brand" href="#/menu"><img src="${LOGO}" alt=""><span><b>MEMORY</b><small>LAB NOTEBOOK</small></span></a>
  <nav class="nav" aria-label="Main">
   <button class="nv" data-go="menu"><svg class="i"><use href="#i-home"/></svg>Tổng quan<span class="k">G M</span></button>
   <button class="nv" data-go="workspace" id="nvWs"><svg class="i"><use href="#i-user"/></svg>Workspace</button>
   <button class="nv" data-act="toggleTree" id="nvProject"><svg class="i"><use href="#i-flask"/></svg>Dự án<svg class="i chev"><use href="#i-right"/></svg></button>
   <div class="tree" id="tree"></div>
   <div class="nvsep" role="separator"></div>
   <button class="nv" data-go="calc"><svg class="i"><use href="#i-calc"/></svg>Tính toán<span class="k">G C</span></button>
   <button class="nv" data-go="analysis"><svg class="i"><use href="#i-atom"/></svg>Kết quả phân tích</button>
   <button class="nv" data-go="chart"><svg class="i"><use href="#i-chart"/></svg>Biểu đồ<span class="k">G H</span></button>
   <button class="nv" data-go="export"><svg class="i"><use href="#i-export"/></svg>Xuất dữ liệu<span class="k">G E</span></button>
   <button class="nv" data-go="archive" id="nvArch"><svg class="i"><use href="#i-archive"/></svg>Lưu trữ<span class="k" id="archN">0</span></button>
   <button class="nv" data-go="trash" id="nvTrash"><svg class="i"><use href="#i-trash"/></svg>Thùng rác<span class="k" id="trashN">0</span></button>
   <a class="nv" id="membersLink" href="/me/members" style="text-decoration:none"><svg class="i"><use href="#i-user"/></svg>Thành viên</a>
   <div id="orgNav"></div>
  </nav>
  <div class="sfoot">
   <button class="avbtn" id="avBtn" aria-label="Tài khoản" aria-haspopup="true"><svg class="i" style="width:14.4px;height:14.4px;fill:#3B2A5C;stroke:none"><use href="#i-user"/></svg></button>
   <button class="setbtn" data-act="settings"><svg class="i" style="width:12.8px;height:12.8px"><use href="#i-gear"/></svg>Cài đặt</button>
  </div>
  <div class="upop" id="upop" role="menu">
   <div class="uh"><span class="avbtn" style="width:32px;height:32px;cursor:default" id="upAv">?</span><div><b id="upName">Người dùng</b><small id="upLab">researcher</small></div></div>
   <button data-act="profile"><svg class="i"><use href="#i-user"/></svg>Hồ sơ</button>
   <button data-act="help"><svg class="i"><use href="#i-help"/></svg>Trợ giúp</button>
   <button class="out" data-act="logout"><svg class="i"><use href="#i-out"/></svg>Đăng xuất</button>
  </div>
 </aside>
 <div class="sidescrim" id="sidescrim"></div>

 <div class="main">
  <header class="top">
   <button class="burger" id="burger" aria-label="Ẩn/hiện menu" aria-expanded="true"><svg class="i"><use href="#i-menu"/></svg></button>
   <div class="crumb" id="crumb"></div>
   <span class="sp"></span>
   <span class="saved" id="saved" role="status"><i></i><span class="savedText">Đã lưu thay đổi</span></span>
   <div class="srch">
    <svg class="i"><use href="#i-search"/></svg>
    <input id="q" type="search" placeholder="Tìm kiếm…" title="Tìm dự án, mẫu, hóa chất" autocomplete="off" aria-label="Thanh tìm kiếm">
    <kbd>/</kbd>
    <div class="sres" id="sres"></div>
   </div>
   <button class="bell" id="themeBtn" type="button" aria-label="Chuyển sang giao diện tối" title="Chuyển sang giao diện tối" aria-pressed="false"><svg class="i"><use href="#i-moon"/></svg></button>
   <div style="position:relative">
    <button class="bell" id="bell" aria-label="Thông báo"><svg class="i"><use href="#i-bell"/></svg><span class="n" id="bn" style="display:none">0</span></button>
    <div class="npop" id="npop"></div>
   </div>
   <div class="uname"><svg viewBox="0 0 24 24"><use href="#i-user"/></svg><span id="topName">Tín</span></div>
  </header>
  <main id="view"></main>
 </div>
</div>`;

export function mountAppShell(slot: HTMLElement): void {
  slot.outerHTML = ICON_SPRITE + APP_SHELL;
  bindThemeToggle();
  applyBackground();
}
