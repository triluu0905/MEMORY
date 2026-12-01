import logo from './logo.png?inline';
import { ICON_SPRITE } from './icons';

const LOGO = logo;

/** Sidebar and topbar of the workspace screen. Ids and classes are bound by workspace-ui.ts, so keep them as they are. */
const APP_SHELL = `<div class="app">
 <aside class="side" id="side">
  <button class="sidetog" id="sidetog" type="button" title="Thu nhỏ menu" aria-label="Thu nhỏ menu"><svg class="i"><use href="#i-right"/></svg></button>
  <a class="brand" href="#/menu"><img src="${LOGO}" alt=""><span><b>MEMORY</b><small>LAB NOTEBOOK</small></span></a>
  <nav class="nav" aria-label="Main">
   <div class="cap">Không gian làm việc</div>
   <button class="nv" data-go="menu"><svg class="i"><use href="#i-home"/></svg>Tổng quan<span class="k">G M</span></button>
   <button class="nv" data-go="workspace"><svg class="i"><use href="#i-user"/></svg>Workspace</button>
   <button class="nv" data-act="toggleTree" id="nvProject"><svg class="i"><use href="#i-flask"/></svg>Dự án<svg class="i chev"><use href="#i-right"/></svg></button>
   <div class="tree" id="tree"></div>
   <button class="nv" data-go="calc"><svg class="i"><use href="#i-calc"/></svg>Tính toán<span class="k">G C</span></button>
   <button class="nv" data-go="chart"><svg class="i"><use href="#i-chart"/></svg>Biểu đồ<span class="k">G H</span></button>
   <button class="nv" data-go="export"><svg class="i"><use href="#i-export"/></svg>Xuất dữ liệu<span class="k">G E</span></button>
   <button class="nv" data-go="archive" id="nvArch"><svg class="i"><use href="#i-ok"/></svg>Lưu trữ<span class="k" id="archN">0</span></button>
   <a class="nv" id="membersLink" href="/me/members" style="text-decoration:none"><svg class="i"><use href="#i-user"/></svg>Thành viên</a>
   <div id="orgNav"></div>
  </nav>
  <div class="sfoot">
   <button class="avbtn" id="avBtn" aria-label="Tài khoản" aria-haspopup="true"><svg class="i" style="width:18px;height:18px;fill:#3B2A5C;stroke:none"><use href="#i-user"/></svg></button>
   <button class="setbtn" data-act="settings"><svg class="i" style="width:16px;height:16px"><use href="#i-gear"/></svg>Cài đặt</button>
  </div>
  <div class="upop" id="upop" role="menu">
   <div class="uh"><span class="avbtn" style="width:40px;height:40px;cursor:default" id="upAv">?</span><div><b id="upName">Người dùng</b><small id="upLab">researcher</small></div></div>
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
   <span class="saved" id="saved"><i></i>Đã lưu</span>
   <div class="srch">
    <svg class="i"><use href="#i-search"/></svg>
    <input id="q" type="search" placeholder="Tìm dự án, mẫu, hóa chất…" autocomplete="off" aria-label="Thanh tìm kiếm">
    <kbd>/</kbd>
    <div class="sres" id="sres"></div>
   </div>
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
}
