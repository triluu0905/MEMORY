import { iconSvg } from '../ui/icon';
import { ICON_SPRITE } from './icons';
import { applyBackground } from './background';
import { applyCardStyle } from './card-style';
import { applyTextSize } from './text-size';
import { bindThemeToggle } from './theme';
import { SIDEBAR } from './sidebar-html';

/** Sidebar and topbar of the workspace screen. Ids and classes are bound by workspace/entry.ts, so keep them as they are. */
const APP_SHELL = `<div class="app">
${SIDEBAR} <div class="sidescrim" id="sidescrim"></div>

 <div class="main">
  <header class="top">
   <button class="burger" id="burger" aria-label="Ẩn/hiện menu" aria-expanded="true">${iconSvg('menu')}</button>
   <div class="crumb" id="crumb"></div>
   <span class="sp"></span>
   <span class="saved" id="saved" role="status"><i></i><span class="savedText">Đã lưu thay đổi</span></span>
   <div class="srch">
    ${iconSvg('search')}
    <input id="q" type="search" placeholder="Tìm kiếm…" title="Tìm dự án, mẫu, hóa chất" autocomplete="off" aria-label="Thanh tìm kiếm">
    <kbd>/</kbd>
    <div class="sres" id="sres"></div>
   </div>
   <button class="bell" id="themeBtn" type="button" aria-label="Chuyển sang giao diện tối" title="Chuyển sang giao diện tối" aria-pressed="false">${iconSvg('moon')}</button>
   <div style="position:relative">
    <button class="bell" id="bell" aria-label="Thông báo">${iconSvg('bell')}<span class="n" id="bn" style="display:none">0</span></button>
    <div class="npop" id="npop" role="region" aria-label="Thông báo"></div>
   </div>
   <div class="uname"><svg viewBox="0 0 24 24"><use href="#i-user"/></svg><span id="topName"></span></div>
  </header>
  <main id="view"></main>
 </div>
</div>`;

export function mountAppShell(slot: HTMLElement): void {
  applyTextSize();
  slot.outerHTML = ICON_SPRITE + APP_SHELL;
  bindThemeToggle();
  applyBackground();
  applyCardStyle();
}
