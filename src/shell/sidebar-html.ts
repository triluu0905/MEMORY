import { iconSvg } from '../ui/icon';
import logo from './logo.png?inline';

/** sessionStorage key: a sidebar action picked on a page, to run once the workspace screen is up. */
export const SIDEBAR_ACTION = 'memory.sidebarAction';
export type SidebarAction = { act: string; pid?: string };

/** The one sidebar, shared by the workspace screen and every other page. workspace/ binds it there, page-sidebar.ts elsewhere. */
export const SIDEBAR = ` <aside class="side" id="side">
  <button class="sidetog" id="sidetog" type="button" title="Thu nhỏ menu" aria-label="Thu nhỏ menu">${iconSvg('right')}</button>
  <a class="brand" href="/me"><img src="${logo}" alt=""><span><b>MEMORY</b><small>LAB NOTEBOOK</small></span></a>
  <nav class="nav" aria-label="Main">
   <button class="nv" data-go="menu">${iconSvg('home')}Tổng quan<span class="k">G M</span></button>
   <button class="nv" data-go="workspace" id="nvWs">${iconSvg('user')}Team</button>
   <button class="nv" data-act="toggleTree" id="nvProject">${iconSvg('flask')}Dự án${iconSvg('right', { cls: 'chev' })}</button>
   <div class="tree" id="tree"></div>
   <div class="nvsep" role="separator"></div>
   <button class="nv" data-go="calc">${iconSvg('calc')}Tính toán<span class="k">G C</span></button>
   <button class="nv" data-go="analysis">${iconSvg('atom')}Kết quả phân tích</button>
   <button class="nv" data-go="chart">${iconSvg('chart')}Biểu đồ<span class="k">G H</span></button>
   <button class="nv" data-go="export">${iconSvg('export')}Xuất dữ liệu<span class="k">G E</span></button>
   <button class="nv" data-go="archive" id="nvArch">${iconSvg('archive')}Lưu trữ<span class="k" id="archN">0</span></button>
   <button class="nv" data-go="trash" id="nvTrash">${iconSvg('trash')}Thùng rác<span class="k" id="trashN">0</span></button>
   <a class="nv" id="membersLink" href="/me/members" style="text-decoration:none">${iconSvg('user')}Thành viên</a>
   <div id="orgNav"></div>
  </nav>
  <div class="sfoot">
   <button class="avbtn" id="avBtn" aria-label="Tài khoản" aria-haspopup="true">${iconSvg('user', { style: 'width:14.4px;height:14.4px;fill:#3B2A5C;stroke:none' })}</button>
   <button class="setbtn" data-act="settings">${iconSvg('gear', { style: 'width:12.8px;height:12.8px' })}Cài đặt</button>
  </div>
  <div class="upop" id="upop" role="menu">
   <div class="uh"><span class="avbtn" style="width:32px;height:32px;cursor:default" id="upAv">?</span><div><b id="upName">Người dùng</b><small id="upLab">researcher</small></div></div>
   <button data-act="profile">${iconSvg('user')}Hồ sơ</button>
   <button data-act="help">${iconSvg('help')}Trợ giúp</button>
   <button class="out" id="pageLogout" data-act="logout">${iconSvg('out')}Đăng xuất</button>
  </div>
 </aside>
`;
